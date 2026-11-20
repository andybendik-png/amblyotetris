import { describe, expect, it } from "vitest";
import { BestPest } from "./bestPest";
import { createRng } from "../game/rng";

const opts = { min: -0.3, max: 1.0, start: 0.6, guess: 1 / 8 };

/** Simulated observer with the same psychometric function and a known threshold. */
function simulate(theta: number, seed: number, trials = 24) {
  const rng = createRng(seed);
  const pest = new BestPest(opts);
  for (let i = 0; i < trials; i++) {
    const x = pest.next();
    pest.record(x, rng() < pest.p(x, theta));
  }
  return pest;
}

describe("Best PEST", () => {
  it("starts at the start value and stays within the screen range", () => {
    const pest = new BestPest(opts);
    expect(pest.next()).toBe(0.6);
    pest.record(0.6, true);
    expect(pest.next()).toBeGreaterThanOrEqual(opts.min);
    expect(pest.next()).toBeLessThanOrEqual(opts.max);
  });

  it("all correct goes harder, all wrong goes easier", () => {
    const up = new BestPest(opts);
    const down = new BestPest(opts);
    for (let i = 0; i < 6; i++) {
      up.record(up.next(), true);
      down.record(down.next(), false);
    }
    expect(up.next()).toBeLessThan(0.6);
    expect(down.next()).toBeGreaterThan(0.6);
  });

  it("all correct ends at the hardest level, all wrong at the easiest", () => {
    const up = new BestPest(opts);
    const down = new BestPest(opts);
    for (let i = 0; i < 24; i++) {
      up.record(up.next(), true);
      down.record(down.next(), false);
    }
    expect(up.next()).toBe(opts.min);
    expect(down.next()).toBe(opts.max);
  });

  it("recovers a known threshold within 0.1 log units on average over 24 trials", () => {
    for (const theta of [0.0, 0.3, 0.7]) {
      const errs = Array.from({ length: 40 }, (_, s) => simulate(theta, 1000 + s).result() - theta);
      const bias = errs.reduce((a, b) => a + b, 0) / errs.length;
      const rms = Math.sqrt(errs.reduce((a, b) => a + b * b, 0) / errs.length);
      expect(Math.abs(bias)).toBeLessThan(0.05);
      expect(rms).toBeLessThan(0.12);
    }
  });

  it("p() rises from the guess rate to 1 − lapse", () => {
    const pest = new BestPest(opts);
    expect(pest.p(-5, 0)).toBeCloseTo(1 / 8, 3);
    expect(pest.p(5, 0)).toBeCloseTo(0.99, 3);
    expect(pest.p(0, 0)).toBeCloseTo(1 / 8 + (1 - 1 / 8 - 0.01) / 2, 6);
  });
});
