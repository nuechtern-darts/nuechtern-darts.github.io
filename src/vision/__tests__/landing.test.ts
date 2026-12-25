import { describe, expect, it } from "vitest";
import type { Point } from "../board";
import { boardToCanonical, DEFAULT_VIEW, pxPerMm } from "../calibration";
import { createImage, type RGBAImage } from "../image";
import { refineNewDarts } from "../pipeline";
import { tipWindow } from "../tipModel";
import { DartTracker, type TrackerEvent } from "../tracker";

const SIZE = DEFAULT_VIEW.size;
const K = pxPerMm(DEFAULT_VIEW);

type Box = { x: number; y: number; w: number; h: number; colour: number };
function picture(...things: Box[]): RGBAImage {
  const img = createImage(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    img.data.fill(90 + ((i * 7919) % 5), i * 4, i * 4 + 3);
    img.data[i * 4 + 3] = 255;
  }
  for (const b of things) {
    const c = boardToCanonical(DEFAULT_VIEW, b);
    for (let y = Math.round(c.y - (b.h * K) / 2); y < c.y + (b.h * K) / 2; y++)
      for (let x = Math.round(c.x - (b.w * K) / 2); x < c.x + (b.w * K) / 2; x++) img.data.fill(b.colour, (y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3);
  }
  return img;
}
// its point ends at 105 mm; the camera blends it in: pale at first, and its thin point not to be seen
const sharp: Box = { x: 0, y: 150, w: 8, h: 90, colour: 20 };
const pale: Box = { x: 0, y: 155, w: 8, h: 80, colour: 60 };
const other: Box = { x: 100, y: 60, w: 8, h: 70, colour: 20 };

const tracker = () => {
  const t = new DartTracker({ view: DEFAULT_VIEW, cameraFoot: { x: 0, y: -400 } });
  t.reset(picture());
  return t;
};
const names = (events: TrackerEvent[]) => events.map((e) => e.type);
const labels = (t: DartTracker) => t.visit.darts.map((d) => d.score.label);

describe("a dart photographed while it lands", () => {
  it("stays one dart and is measured again once it is sharp", () => {
    const t = tracker();
    expect(names(t.process(picture(pale), 5000))).toEqual(["dart"]);
    const [first] = t.visit.darts;
    const events = t.process(picture(sharp), 5600);
    expect(events).toMatchObject([{ type: "dart", again: first.score }]);
    expect(t.visit.darts).toHaveLength(1);
    expect(t.visit.darts[0].id).toBe(first.id);
    expect(t.visit.darts[0].tip!.y).toBeLessThan(first.tip!.y - 5);
    // the picture is still now
    expect(names(t.process(picture(sharp), 6000))).toEqual([]);
  });

  it("does not end the visit twice or too early", () => {
    const t = tracker();
    const near = { ...other, x: -100 };
    t.process(picture(other), 1000);
    t.process(picture(other, near), 4000);
    expect(names(t.process(picture(other, near, pale), 7000))).toEqual(["dart", "visit-complete"]);
    expect(names(t.process(picture(other, near, sharp), 7600))).toEqual(["dart"]);
    expect(t.visit.phase).toBe("complete");
    expect(t.visit.darts).toHaveLength(3);
  });

  it("sees another dart that lands somewhere else in the same moment", () => {
    const t = tracker();
    t.process(picture(pale), 5000);
    t.process(picture(sharp, other), 5600);
    expect(labels(t)).toHaveLength(2);
    expect(new Set(t.visit.darts.map((d) => d.id)).size).toBe(2);
  });

  it("leaves a dart alone that the player has corrected", () => {
    const t = tracker();
    t.process(picture(pale), 5000);
    t.correctDart(t.visit.darts[0].id, { x: 0, y: 10 });
    t.process(picture(sharp), 5600);
    expect(labels(t)[0]).toBe("25");
  });
});

describe("what the tip model does not take for a dart", () => {
  /** One peak in the middle of the window with the given confidence. */
  const answer = (sure: number) => async () => {
    const out = new Float32Array(3 * 128 * 128);
    out.fill(-10, 0, 128 * 128);
    out[64 * 128 + 64] = Math.log(sure / (1 - sure));
    return out;
  };
  const refine = async (t: DartTracker, before: RGBAImage, after: RGBAImage, sure: number) =>
    names((await refineNewDarts(answer(sure), t, DEFAULT_VIEW, before, after, t.process(after))).events);

  it("is still one if it brings edges of its own", async () => {
    const t = tracker();
    expect(await refine(t, picture(), picture(sharp), 0.09)).toEqual(["dart"]);
    expect(await refine(t, picture(sharp), picture(sharp, { ...sharp, x: 9 }), 0.09)).toEqual(["dart"]);
  });

  it("counts once if it comes in several pieces", async () => {
    const t = tracker();
    expect(await refine(t, picture(), picture({ ...other, h: 40 }, sharp), 0.09)).toEqual(["dart"]);
    expect(t.visit.darts).toHaveLength(1);
    expect(Math.abs(t.visit.darts[0].tip!.x)).toBeLessThan(5);
  });

  it("is no dart if every edge is where it was", async () => {
    // a large patch gets darker, with all the lines on it
    const lines = (k: number) => Array.from({ length: 12 }, (_, i): Box => ({ x: 0, y: 105 + i * 8, w: 30, h: 4, colour: Math.round(230 * k) }));
    const patch = (k: number) => picture({ x: 0, y: 150, w: 30, h: 100, colour: Math.round(170 * k) }, ...lines(k));
    for (const [sure, left] of [[0.09, []], [0.3, []], [0.8, ["dart"]]] as const) {
      const t = tracker();
      t.reset(patch(1));
      expect(await refine(t, patch(1), patch(0.75), sure)).toEqual(left);
    }
  });
});

describe("a dart that is touched by another one", () => {
  const nudged: Box = { ...sharp, x: 2, y: 151 };
  /** The dart `sharp` is in the board and moves a little, maybe because of `more`. The model answers with these places, one after the other. */
  const touch = async (more: Box[], ...answers: (Point | null)[]) => {
    const t = tracker();
    const before = picture(sharp), after = picture(nudged, ...more);
    t.process(before, 1000);
    const events = t.process(after, 5000);
    const old = t.visit.darts[0], d = t.visit.darts[1];
    const { left, top } = tipWindow(boardToCanonical(DEFAULT_VIEW, d.tip!), { pixels: d.pixels, width: SIZE });
    const run = async () => {
      const at = boardToCanonical(DEFAULT_VIEW, answers.shift() ?? old.tip!);
      const out = new Float32Array(3 * 128 * 128);
      out.fill(-10, 0, 128 * 128);
      out[Math.floor((at.y - top) / 2) * 128 + Math.floor((at.x - left) / 2)] = 3;
      return out;
    };
    const refined = await refineNewDarts(run, t, DEFAULT_VIEW, before, after, events);
    return { t, events: names(refined.events), left: answers.length };
  };

  it("is not counted a second time", async () => {
    const { t, events } = await touch([], null);
    expect(events).toEqual([]);
    expect(t.visit.darts).toHaveLength(1);
  });

  it("is not measured in place of the new one", async () => {
    const { t, events, left } = await touch([{ ...sharp, x: 14, y: 140 }], null, { x: 14, y: 95 });
    expect(events).toEqual(["dart"]);
    expect(left).toBe(0);
    expect(t.visit.darts[1].tip!.x).toBeCloseTo(14, 0);
    expect(t.visit.darts[1].tip!.y).toBeCloseTo(95, 0);
  });

  it("does not hide a dart whose point is right beside its own", async () => {
    const { t, events } = await touch([{ ...sharp, x: 11 }], null, null);
    expect(events).toEqual(["dart"]);
    expect(t.visit.darts).toHaveLength(2);
  });
});
