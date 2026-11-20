import { describe, expect, it } from "vitest";
import { linearFit, mean, shuffle } from "./stats";
import { createRng } from "../game/rng";

describe("stats", () => {
  it("mean", () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(mean([])).toBeNaN();
  });
  it("linear fit", () => {
    const f = linearFit([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }])!;
    expect(f.slope).toBeCloseTo(2, 9);
    expect(f.intercept).toBeCloseTo(1, 9);
    expect(linearFit([{ x: 1, y: 1 }])).toBeNull();
    expect(linearFit([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull();
  });
  it("shuffle keeps the elements", () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(shuffle(xs, createRng(3)).sort()).toEqual(xs);
  });
});
