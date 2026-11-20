import { describe, expect, it } from "vitest";
import { acuityRange, buildResult, combineRuns, contrastLogmar, floorFor, formatResult, stereoRunToArcsec } from "./session";
import type { DeviceCalibration } from "./types";

const device: DeviceCalibration = { v: 1, deviceType: "laptop", cssPxPerMm: 4, dpr: 2, distanceMm: 500, method: "diagonal", diagonalInches: 14, calibratedAt: "2026-01-01T00:00:00Z" };
const g = { cssPxPerMm: 4, dpr: 2, distanceMm: 500 };

describe("ranges", () => {
  it("acuity range: min from 1 px gap, max capped at 1.3 or the stage", () => {
    const r = acuityRange(g, 1000);
    // 1 px = 0.125 mm at 500 mm ≈ 0.86 arcmin → logMAR ≈ −0.066
    expect(r.min).toBeCloseTo(-0.066, 2);
    expect(r.max).toBeLessThanOrEqual(1.3);
    expect(acuityRange(g, 100).max).toBeLessThan(1.3);
  });
  it("contrast C is 2.8° when it fits", () => {
    expect(contrastLogmar(g, 2000)).toBeCloseTo(Math.log10(33.6), 3);
    expect(contrastLogmar(g, 150)).toBeLessThan(Math.log10(33.6));
  });
  it("floors", () => {
    expect(floorFor("stereo", g)).toBe(52); // 1 px ≈ 51.6 arcsec
    expect(floorFor("contrast", g)).toBeGreaterThan(2.5);
    expect(floorFor("worth4", g)).toBeNull();
  });
});

describe("combining runs", () => {
  it("averages numeric runs and reports run 2 − run 1", () => {
    expect(combineRuns("acuity", [{ result: 0.1, trials: [] }, { result: 0.2, trials: [] }])).toEqual({ result: 0.15, runDiff: 0.1 });
    expect(combineRuns("acuity", [{ result: 0.1, trials: [] }])).toEqual({ result: 0.1, runDiff: null });
  });
  it("Worth keeps agreeing categories only", () => {
    expect(combineRuns("worth4", [{ result: "fusion/suppress-left", trials: [] }, { result: "fusion/fusion", trials: [] }]).result).toBe("fusion/unclear");
  });
  it("stereo pixels → arcsec", () => {
    expect(stereoRunToArcsec({ result: 2, trials: [] }, g).result).toBe(103);
  });
  it("builds a full record", () => {
    const r = buildResult({ test: "stereo", eye: "both", mode: "quick", device, glassesCal: { red: "#e84a4a", cyan: "#4ae8e8", redEye: "left" }, runs: [{ result: 103, trials: [{ stim: 2, answer: "0", correct: true }] }] });
    expect(r).toMatchObject({ unit: "arcsec", glasses: true, trialCount: 1, floor: 52, deviceType: "laptop", distanceMm: 500, methodVersion: 1 });
    const a = buildResult({ test: "acuity", eye: "left", mode: "quick", device, glassesCal: { red: "#e84a4a", cyan: "#4ae8e8", redEye: "left" }, runs: [{ result: 0, trials: [] }] });
    expect(a.glassesCal).toBeNull();
  });
});

describe("display", () => {
  it("acuity shows logMAR, Snellen and decimal", () => {
    const f = formatResult({ test: "acuity", result: 0 });
    expect(f.main).toBe("0.00 logMAR");
    expect(f.extra.join(" ")).toContain("6/6");
    expect(f.extra.join(" ")).toContain("1.00");
  });
});
