import { describe, expect, it } from "vitest";
import { fieldCentre, parseScore } from "@/vision/board";
import { boardDarts, density, fieldCounts, groupOf, placesOf } from "../heatmap";
import { correctDart, dartWithPlace, DEFAULT_SETTINGS, type Dart, type Turn } from "../x01";

const d = (label: string, x?: number, y?: number): Dart => (x === undefined ? parseScore(label)! : { ...parseScore(label)!, at: [x, y!] });
const turn = (...darts: Dart[]): Turn => ({ kind: "darts", darts });
const game = (turns: Turn[], over: object = {}) => ({ players: ["me", "you"], settings: { ...DEFAULT_SETTINGS, legsToWin: 1 }, turns, starter: 0, createdAt: 1, finishedAt: null, ...over });

describe("heatmap", () => {
  it("takes only the player's own darts, latest game first", () => {
    const old = game([turn(d("5"), d("5"), d("5")), turn(d("19"), d("19"), d("19"))]);
    const late = game([turn(d("T20", 1, 103))], { createdAt: 9 });
    const darts = boardDarts([old, late], "me");
    expect(darts.map((t) => [t.dart.label, t.game])).toEqual([["T20", 0], ["5", 1], ["5", 1], ["5", 1]]);
    expect(placesOf(darts.map((t) => t.dart))).toEqual([{ x: 1, y: 103 }]);
    expect(fieldCounts(darts.map((t) => t.dart)).get("5-1")).toBe(3);
  });

  it("leaves out drills and other games, where the target is given", () => {
    const turns = [turn(d("D1", 50, 158), d("D1"), d("0"))];
    for (const mode of ["bobs27", "score99", "atc", "nine", "cricket"]) expect(boardDarts([game(turns, { mode, players: ["me"] })], "me")).toEqual([]);
  });

  it("tells scoring darts from those thrown to finish", () => {
    const turns = [180, 180].flatMap(() => [turn(d("T20"), d("T20"), d("T20")), turn(d("0"), d("0"), d("0"))]);
    const darts = boardDarts([game([...turns, turn(d("20"), d("20"), d("T7"))])], "me"); // 141, 121, 101
    expect(darts.every((t) => t.scoring)).toBe(true);
    const more = boardDarts([game([...turns, turn(d("T20"), d("T19"), d("D12"))])], "me"); // 141, 81, 24
    expect(more.slice(-3).map((t) => t.scoring)).toEqual([true, false, false]);
  });

  it("finds the middle of the group beside the treble", () => {
    const t20 = fieldCentre(parseScore("T20")!);
    const near = Array.from({ length: 12 }, (_, i) => ({ x: t20.x - 8 + (i % 2 ? 3 : -3), y: t20.y - 5 }));
    const g = groupOf([...near, { x: 0, y: -166 }])!;
    expect(g.target).toBe(20);
    expect(g.darts).toBe(12);
    expect(g.off.x).toBeCloseTo(-8);
    expect(g.off.y).toBeCloseTo(-5);
    expect(groupOf(near.slice(0, 5))).toBeNull();
  });

  it("is densest where the darts are, top left first", () => {
    const m = density([{ x: -100, y: 100 }], 200, 7);
    const at = m.values.indexOf(1);
    const [col, row] = [at % m.size, Math.floor(at / m.size)];
    expect(Math.abs((col + 0.5) * m.cell - 100)).toBeLessThanOrEqual(m.cell);
    expect(Math.abs((row + 0.5) * m.cell - 100)).toBeLessThanOrEqual(m.cell);
  });

  it("keeps a place only when it lies in the field that counts", () => {
    expect(dartWithPlace(parseScore("T20")!, { x: 1.234, y: 103 }).at).toEqual([1.2, 103]);
    expect(dartWithPlace(parseScore("T20")!, { x: 0, y: 130 }).at).toBeUndefined();
    expect(dartWithPlace(parseScore("T20")!, null).at).toBeUndefined();
  });

  it("loses the place of a dart that is corrected to another field", () => {
    const turns = [turn(d("T20", 1, 103))];
    expect(correctDart(turns, 0, 0, d("20"))[0]).toEqual(turn(d("20")));
    expect(correctDart(turns, 0, 0, d("T20"))).toBe(turns);
  });
});
