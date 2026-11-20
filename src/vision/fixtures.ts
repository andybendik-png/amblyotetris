import type { EyeTestResult } from "./types";

/** A valid result for tests. */
export function sampleResult(over: Partial<EyeTestResult> = {}): EyeTestResult {
  return {
    v: 1,
    at: "2026-11-20T10:00:00.000Z",
    test: "acuity",
    methodVersion: 1,
    eye: "right",
    mode: "quick",
    deviceType: "laptop",
    cssPxPerMm: 4.4,
    dpr: 2,
    distanceMm: 500,
    glasses: false,
    glassesCal: null,
    result: 0.12,
    unit: "logMAR",
    floor: -0.4,
    runDiff: null,
    trialCount: 2,
    runs: [{ result: 0.12, trials: [{ stim: 0.5, answer: "3", correct: true }, { stim: 0.2, answer: "cant", correct: false }] }],
    note: null,
    ...over,
  };
}
