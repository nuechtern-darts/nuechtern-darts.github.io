import { describe, expect, it } from "vitest";
import { nextZoom, TIGHT_FILL, zoomToFit, ZOOM_FILL } from "../zoom";
import { calibrationBoardPoints, RADII } from "../board";

/** Board straight in front of the camera, centred at (cx, cy), pxPerMm pixels per mm (y down in the picture). */
function frontal(cx: number, cy: number, pxPerMm: number) {
  return calibrationBoardPoints().map((p) => ({ x: cx + p.x * pxPerMm, y: cy - p.y * pxPerMm }));
}

describe("zoom to fit", () => {
  it("zooms a small centred board until it fills the picture", () => {
    const f = zoomToFit(frontal(540, 960, 1), 1080, 1920);
    // board edge at 225.5 px, may grow to 0.85 * 540
    expect(f).toBeCloseTo((ZOOM_FILL * 540) / RADII.board, 2);
  });

  it("allows less zoom for a board off to the side", () => {
    const centred = zoomToFit(frontal(540, 960, 1), 1080, 1920);
    const aside = zoomToFit(frontal(700, 960, 1), 1080, 1920);
    expect(aside).toBeLessThan(centred);
  });

  it("asks to zoom out when the board is cut off", () => {
    expect(zoomToFit(frontal(540, 960, 2.6), 1080, 1920)).toBeLessThan(1);
  });

  it("does not hunt for tiny changes", () => {
    expect(nextZoom(1, 1.05, 1, 5)).toBeNull();
    expect(nextZoom(1, 1.8, 1, 5)).toBeCloseTo(1.8);
    expect(nextZoom(4, 2, 1, 5)).toBe(5);
    expect(nextZoom(5, 2, 1, 5)).toBeNull();
    expect(nextZoom(2, 0.9, 1, 5)).toBeCloseTo(1.8);
    expect(nextZoom(1, 0.9, 1, 5)).toBeNull();
  });

  it("stays with the main camera as long as the whole board fits", () => {
    // a board off to one side, as wide as zoom 0.9 would like it, seen at several zooms
    const next = (zoom: number, pxPerMm: number) => {
      const pts = frontal(540 - 80 * zoom, 960, pxPerMm * zoom);
      return nextZoom(zoom, zoomToFit(pts, 1080, 1920), 0.5, 10, zoomToFit(pts, 1080, 1920, TIGHT_FILL));
    };
    expect(next(0.5, 1.9)).toBe(1);
    expect(next(0.9, 1.9)).toBe(1);
    expect(next(1, 1.9)).toBeNull();
    // too close for the main camera
    const wide = next(1, 2.4)!;
    expect(wide).toBeLessThan(0.9);
    expect(next(wide, 2.4)).toBeNull();
    // plenty of room
    expect(next(0.5, 1.2)).toBeGreaterThan(1.1);
  });
});

describe("closest turn", () => {
  it("keeps the numbers where the player set them when the board is found again", async () => {
    const { closestTurn } = await import("../pipeline");
    const { rotatePoints } = await import("../autocalib");
    const { computeHomography } = await import("../homography");
    const truth = frontal(540, 960, 1.5);
    const H = computeHomography(calibrationBoardPoints(), truth);
    for (const t of [36, 72, 108, 324]) {
      // found again, turned by some segments and shifted a little
      const found = rotatePoints(H, t).map((p) => ({ x: p.x + 6, y: p.y - 4 }));
      const best = closestTurn(found, H);
      best.forEach((p, i) => expect(Math.hypot(p.x - truth[i].x - 6, p.y - truth[i].y + 4)).toBeLessThan(1e-6));
    }
  });
});
