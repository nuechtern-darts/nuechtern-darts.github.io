"""
Puts a real dart onto other fields of the same board.

A dark steel point on a black field cannot be seen: the picture alone does not
tell where it ends, neither to the model nor to the person who labels it. The
same dart on a white field shows it clearly. So the dart, its shadow and its
known tip are taken off the white field and put onto the board turned by some
fields: white becomes black, green becomes red. That way the model learns how
far a point reaches out of its barrel.
"""
from __future__ import annotations

import glob
import os

import cv2
import numpy as np

VIEW = 720
LIGHT_FIELD = 90  # darkest channel of a white field, 0..255; coloured and black fields stay below
SHADOW = (0.45, 1.45)  # how much darker or brighter a shadow or a gleam makes the board
GAP = 5  # px along the dart
ROUND = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


def cut(board: np.ndarray, origin, h: int, w: int) -> np.ndarray:
    """The window at `origin` out of a whole view, black where it reaches beyond."""
    x0, y0 = origin
    out = np.zeros((h, w, 3), np.float32)
    X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(VIEW, x0 + w), min(VIEW, y0 + h)
    out[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0] = board[Y0:Y1, X0:X1]
    return out


def turned(board: np.ndarray, fields: int) -> np.ndarray:
    c, s, m = np.cos(np.radians(18 * fields)), np.sin(np.radians(18 * fields)), VIEW / 2 - 0.5
    M = np.array([[c, -s, m - c * m + s * m], [s, c, m - s * m - c * m]])
    return cv2.warpAffine(board, M, (VIEW, VIEW), flags=cv2.INTER_LINEAR)


def whole_dart(dart: np.ndarray, tip) -> bool:
    """Whether the dart was found without a gap from its tip to the end of its barrel."""
    yy, xx = np.nonzero(dart)
    far = np.hypot(xx - tip[0], yy - tip[1])
    front = (far > 8) & (far < 70)
    if front.sum() < 150:
        return False
    way = np.array([np.median(xx[front]) - tip[0], np.median(yy[front]) - tip[1]])
    way /= np.hypot(*way) + 1e-6
    near = cv2.dilate(dart, ROUND(7))
    h, w = dart.shape
    gap = 0
    for step in range(2, 60):
        x, y = int(tip[0] + way[0] * step), int(tip[1] + way[1] * step)
        if not (0 <= x < w and 0 <= y < h):
            break
        gap = 0 if near[y, x] else gap + 1
        if gap > GAP:
            return False
    return True


class OtherFields:
    def __init__(self, folder: str):
        """`folder` holds pictures of the bare board: whole views, 720x720."""
        files = sorted(glob.glob(os.path.join(folder, "*.png")) + glob.glob(os.path.join(folder, "*.jpg")))
        self.boards = [cv2.imread(f)[..., ::-1].copy() for f in files]
        self.turns = [[turned(b, k) for k in range(20)] for b in self.boards]

    def lift(self, before: np.ndarray, after: np.ndarray, origin, tip):
        """Takes the dart off the board. None if its tip does not stick in a white field."""
        h, w = before.shape[:2]
        x, y = int(tip[0]), int(tip[1])
        spot = before[max(0, y - 2):y + 3, max(0, x - 2):x + 3]
        if spot.size == 0 or np.median(spot.min(2)) < LIGHT_FIELD:
            return None
        b, a = before.astype(np.float32), after.astype(np.float32)
        # the bare board that looks most like this one, in the light of this picture
        best = None
        for n, board in enumerate(self.boards):
            c = cut(board, origin, h, w)
            m = (c.max(2) > 60) & (b.max(2) > 0)
            if m.sum() < 200:
                continue
            gain = np.array([np.median(b[..., i][m] / np.maximum(c[..., i][m], 8)) for i in range(3)], np.float32)
            off = np.median(np.abs(c * gain - b)[m])
            if best is None or off < best[0]:
                best = (off, n, gain, c * gain)
        if best is None or best[0] > 12:
            return None
        _, n, gain, bare = best
        # darts that stuck there before stay where they are
        old = (cv2.GaussianBlur(np.abs(bare - b), (0, 0), 1.5).max(2) > 38).astype(np.uint8)
        old = cv2.dilate(cv2.morphologyEx(old, cv2.MORPH_OPEN, ROUND(5)), ROUND(5))
        # a shadow or a gleam keeps the colour of the board, a dart does not
        top, strongest = b.max(2), b.argmax(2)[..., None]
        ratio = (np.take_along_axis(a, strongest, 2)[..., 0] + 6) / (top + 6)
        light = (ratio > SHADOW[0]) & (ratio < SHADOW[1]) & (np.abs(a - b * ratio[..., None]).max(2) < 14 + 0.06 * top)
        change = np.abs(a - b).max(2)
        dart = (change > 14) & ~light & ~((top < 45) & ((a - b).max(2) < 10))
        joined = cv2.morphologyEx(dart.astype(np.uint8), cv2.MORPH_CLOSE, ROUND(3))
        count, piece, stats, _ = cv2.connectedComponentsWithStats(joined, connectivity=8)
        yy, xx = np.mgrid[:h, :w]
        at_tip = np.hypot(xx + 0.5 - tip[0], yy + 0.5 - tip[1]) < 5
        keep = np.zeros_like(joined)
        for i in range(1, count):
            if stats[i, 4] > 150 or (at_tip & (piece == i)).any():
                keep[piece == i] = 1
        keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, ROUND(5))
        # a pale barrel in front of a pale field: only its outline differs
        outline, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(keep, [c for c in outline if cv2.contourArea(c) < 1500], -1, 1, cv2.FILLED)
        if not whole_dart(keep, tip):
            return None
        inner = cv2.erode(cv2.morphologyEx(keep, cv2.MORPH_OPEN, ROUND(5)), ROUND(3))
        outer = cv2.dilate(keep, ROUND(3))
        # at its edge a dart lets some of the board through
        la, lb = a.mean(2), b.mean(2)
        lo, hi = cv2.erode(la, np.ones((3, 3), np.uint8)), cv2.dilate(la, np.ones((3, 3), np.uint8))
        shaded = lb * np.where(light, np.minimum(ratio, 1), 1)
        edge = np.where(lb > 60, (shaded - la) / np.maximum(lb - lo, 12), (la - lb) / np.maximum(hi - lb, 12))
        cover = np.where(inner > 0, 1, np.where(outer > 0, np.clip(edge, 0, 1), 0)).astype(np.float32)[..., None]
        paint = np.clip((a - (1 - cover) * b) / np.maximum(cover, 0.25), 0, 255)
        shade = np.where(light & (change > 6) & (top > 45) & (outer == 0), ratio, 1).astype(np.float32)
        shade = cv2.GaussianBlur(shade, (0, 0), 0.8)[..., None]
        return n, gain, old[..., None].astype(np.float32), cover, paint, shade, (inner == 0)[..., None], (b.max(2) > 0)[..., None]

    def put(self, before: np.ndarray, lifted, origin, fields: int, darker: float) -> tuple[np.ndarray, np.ndarray]:
        """The dart on the board turned by `fields`; its thin parts (the point) `darker` times as bright."""
        n, gain, old, cover, paint, shade, thin, seen = lifted
        h, w = before.shape[:2]
        b = cut(self.turns[n][fields % 20], origin, h, w) * gain * (1 - old) + before * old
        a = b * shade * (1 - cover) + np.where(thin, paint * darker, paint) * cover
        whole = lambda im: np.clip(im * seen, 0, 255).astype(np.uint8)
        return whole(b), whole(a)
