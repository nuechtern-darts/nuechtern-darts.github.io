/**
 * Where a player's darts landed in real games: the field of each dart, and its
 * exact place where the camera counted.
 */
import { fieldCentre, makeScore, type Point, type Score } from "@/vision/board";
import { replay } from "./replay";
import type { GameLike } from "./training";
import type { Dart } from "./x01";

/** A dart that was thrown: `game` numbers the player's games (0 = the latest). `scoring`: 100 or more were left, so it was thrown for points, not at a double. */
export type Thrown = { dart: Dart; game: number; time: number; scoring: boolean };

export const fieldKey = (s: Score) => `${s.segment}-${s.multiplier}`;

/**
 * All darts of a player that count, those of the latest game first. Only 501
 * and the like: in a drill (or Cricket) the target is given, so doubles
 * practice would look as if the player missed the treble.
 */
export function boardDarts(games: GameLike[], player: string): Thrown[] {
  const played: { time: number; darts: Omit<Thrown, "game" | "time">[] }[] = [];
  for (const g of games) {
    if (g.mode && g.mode !== "x01") continue;
    const seat = g.players.indexOf(player);
    if (seat < 0 || g.turns.length === 0) continue;
    const darts = replay(g).legs.flatMap((l) =>
      l.turns.flatMap((t) => {
        if (t.player !== seat || t.turn.kind !== "darts") return [];
        let left = t.remainingBefore;
        return t.turn.darts.slice(0, t.dartsThrown).map((dart) => {
          const scoring = left >= 100;
          left -= dart.points;
          return { dart, scoring };
        });
      }),
    );
    if (darts.length) played.push({ time: g.finishedAt ?? g.createdAt, darts });
  }
  return played.sort((a, b) => b.time - a.time).flatMap(({ time, darts }, game) => darts.map((d) => ({ ...d, game, time })));
}

/** Darts per field, key "segment-multiplier" (0-0 = miss). */
export function fieldCounts(darts: Dart[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const d of darts) out.set(fieldKey(d), (out.get(fieldKey(d)) ?? 0) + 1);
  return out;
}

/** The places the camera measured. */
export const placesOf = (darts: Dart[]): Point[] => darts.flatMap((d) => (d.at ? [{ x: d.at[0], y: d.at[1] }] : []));

/** Darts this close (mm) to a treble count as thrown at it. The double behind it and the bull are further away. */
const GROUP_MM = 60;
const GROUP_MIN = 10;

export type Group = {
  target: 20 | 19;
  darts: number;
  /** Middle of the darts, on the board. */
  middle: Point;
  /** From the middle of the treble to the middle of the darts (mm): x to the right, y up. */
  off: Point;
};

/** The scoring darts around the treble the player throws at (20 or 19), and where their middle lies. Null with too few of them. */
export function groupOf(places: Point[]): Group | null {
  const around = (target: 20 | 19) => {
    const t = fieldCentre(makeScore(target, 3));
    return { target, t, near: places.filter((p) => Math.hypot(p.x - t.x, p.y - t.y) <= GROUP_MM) };
  };
  const [a, b] = [around(20), around(19)];
  const { target, t, near } = b.near.length > a.near.length ? b : a;
  if (near.length < GROUP_MIN) return null;
  const middle = { x: near.reduce((s, p) => s + p.x, 0) / near.length, y: near.reduce((s, p) => s + p.y, 0) / near.length };
  return { target, darts: near.length, middle, off: { x: middle.x - t.x, y: middle.y - t.y } };
}

export type Density = { size: number; /** Millimetres per cell; the grid is centred on the bull. */ cell: number; /** Row by row from the top left, 0 to 1 (the densest place). */ values: Float32Array };

/** How densely the darts lie around every place of the board: each dart is spread as a soft spot of `sigma` mm. */
export function density(places: Point[], radius: number, sigma: number, cell = 2): Density {
  const size = Math.ceil((2 * radius) / cell);
  const values = new Float32Array(size * size);
  const reach = Math.ceil((3 * sigma) / cell);
  let max = 0;
  for (const p of places) {
    const cx = (p.x + radius) / cell - 0.5;
    const cy = (radius - p.y) / cell - 0.5;
    const [x0, y0] = [Math.round(cx), Math.round(cy)];
    for (let y = Math.max(0, y0 - reach); y <= Math.min(size - 1, y0 + reach); y++)
      for (let x = Math.max(0, x0 - reach); x <= Math.min(size - 1, x0 + reach); x++) {
        const d2 = ((x - cx) ** 2 + (y - cy) ** 2) * cell * cell;
        const v = (values[y * size + x] += Math.exp(-d2 / (2 * sigma * sigma)));
        if (v > max) max = v;
      }
  }
  if (max > 0) for (let i = 0; i < values.length; i++) values[i] /= max;
  return { size, cell, values };
}
