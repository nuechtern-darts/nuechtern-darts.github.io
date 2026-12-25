import { applyH, computeHomography } from "./homography";
import { calibrationBoardPoints, polar, RADII, type Point } from "./board";

/** Share of the picture (each way, around the middle) the whole board may fill after zooming. */
export const ZOOM_FILL = 0.85;
/** Share of the picture the whole board may fill at most, rather than changing to the wide-angle camera. */
export const TIGHT_FILL = 0.97;
/** From this zoom on an iPhone takes its main camera. Below, it takes the wide-angle one, whose picture is much darker and softer. */
export const MAIN_CAMERA = 1;

/**
 * How much closer the camera may zoom so the whole board (number ring
 * included) still fits in the picture with a margin. 1 means it fits
 * as it is, above 1 means zoom in by that factor, below 1 means the
 * board is cut off and the camera should zoom out. The camera zooms
 * around the middle of the picture, so a board off to one side allows
 * less zoom.
 */
export function zoomToFit(points: Point[], width: number, height: number, fill = ZOOM_FILL): number {
  const H = computeHomography(calibrationBoardPoints(), points);
  const cx = width / 2;
  const cy = height / 2;
  let f = Infinity;
  for (let a = 0; a < 360; a += 10) {
    const p = applyH(H, polar(RADII.board, a));
    const dx = Math.abs(p.x - cx);
    const dy = Math.abs(p.y - cy);
    if (dx > 1e-6) f = Math.min(f, (fill * cx) / dx);
    if (dy > 1e-6) f = Math.min(f, (fill * cy) / dy);
  }
  return Number.isFinite(f) ? f : 1;
}

/**
 * The zoom to set next, or null when the current one is close enough (no
 * hunting back and forth). `room` is how much closer the camera may zoom until
 * the board only just fits (TIGHT_FILL): as long as it does, the main camera
 * stays in use. The two cameras see the board from slightly different places,
 * so changing to the main one takes a little more room than staying with it.
 */
export function nextZoom(current: number, factor: number, min: number, max: number, room = factor): number | null {
  const wide = current < MAIN_CAMERA;
  const mainFits = current * room >= MAIN_CAMERA * (wide ? 1.03 : 1);
  const target = Math.min(max, Math.max(min, mainFits ? MAIN_CAMERA : 0, current * factor));
  if (Math.abs(target - current) < 0.05) return null;
  if (wide && mainFits) return target;
  // zoom in only when it gains clearly, zoom out as soon as the board is cut off
  if (factor > 1 && factor < 1.12) return null;
  if (factor <= 1 && factor > 0.98) return null;
  return target;
}
