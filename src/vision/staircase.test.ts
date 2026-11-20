import { describe, expect, it } from "vitest";
import { Staircase } from "./staircase";

const levels = [1, 2, 3, 4, 5, 6, 7, 8];
const base = { levels, start: 5, down: 2, maxReversals: 8, maxTrials: 40, useReversals: 4 };

describe("Levitt staircase", () => {
  it("2-down/1-up: two correct step down, one wrong steps up", () => {
    const s = new Staircase(base);
    s.record(true);
    expect(s.level).toBe(5);
    s.record(true);
    expect(s.level).toBe(4);
    s.record(false);
    expect(s.level).toBe(5);
    expect(s.reversals).toEqual([5]);
  });

  it("a wrong answer resets the correct run", () => {
    const s = new Staircase(base);
    s.record(true);
    s.record(false);
    s.record(true);
    expect(s.level).toBe(6);
  });

  it("initial step applies until the first reversal", () => {
    const s = new Staircase({ ...base, start: 7, initialStep: 2 });
    s.record(true);
    s.record(true);
    expect(s.level).toBe(5);
    s.record(false);
    expect(s.level).toBe(6);
  });

  it("clamps at both ends", () => {
    const s = new Staircase({ ...base, start: 0 });
    s.record(true);
    s.record(true);
    expect(s.level).toBe(0);
    const t = new Staircase({ ...base, start: 7 });
    t.record(false);
    expect(t.level).toBe(7);
  });

  it("1-up/1-down alternating oscillates and the threshold is the mean of the last reversals", () => {
    const s = new Staircase({ ...base, down: 1, start: 4 });
    for (let i = 0; i < 10; i++) s.record(i % 2 === 0);
    expect(s.reversals.length).toBeGreaterThan(4);
    expect(s.threshold()).toBeCloseTo(4.5, 9);
  });

  it("converges near the 70.7 % point of a deterministic-ish observer", () => {
    // Observer always right at level >= 3, always wrong below.
    const s = new Staircase(base);
    while (!s.done) s.record(s.level >= 3);
    expect(s.threshold()).toBeGreaterThanOrEqual(2);
    expect(s.threshold()).toBeLessThanOrEqual(5);
    expect(s.reversals.length).toBe(8);
  });

  it("stops at maxTrials and reports hitting the floor", () => {
    const s = new Staircase({ ...base, maxTrials: 14 });
    while (!s.done) s.record(true);
    expect(s.trials.length).toBe(14);
    expect(s.hitFloor()).toBe(true);
    expect(s.threshold()).toBe(1);
  });
});
