/**
 * Turning one or two finished runs into a stored result, plus the screen-dependent limits
 * of each test. Pure functions, so the UI stays thin.
 */
import { minWeber } from "./draw";
import { CONTRAST_SIZE_DEG, type WorthCategory } from "./procedures";
import { mean } from "./stats";
import type { DeviceCalibration, EyeTestResult, GlassesCalibration, RunRecord, TestEye, TestId, TestMode } from "./types";
import { TEST_INFO } from "./types";
import { logmarToDecimal, logmarToSnellen, marToLogmar, pxToArcmin, pxToArcsec, smallestLogmar, stereoFloorArcsec, type ScreenGeometry, weberToLogCS } from "./units";

export const geometryOf = (d: DeviceCalibration): ScreenGeometry => ({ cssPxPerMm: d.cssPxPerMm, dpr: d.dpr, distanceMm: d.distanceMm });

/** Largest Landolt gap (logMAR) whose C fits in 80 % of the stage's smaller side. */
export function largestFittingLogmar(g: ScreenGeometry, stageMinPx: number): number {
  const gapPx = (stageMinPx * 0.8) / 5;
  return marToLogmar(pxToArcmin(gapPx, g));
}

export function acuityRange(g: ScreenGeometry, stageMinPx: number): { min: number; max: number } {
  const min = smallestLogmar(g);
  const max = Math.max(min + 0.3, Math.min(1.3, largestFittingLogmar(g, stageMinPx)));
  return { min: Math.round(min * 1000) / 1000, max: Math.round(max * 1000) / 1000 };
}

/** logMAR of the contrast-test C: 2.8° overall, or smaller if the stage cannot fit it. */
export function contrastLogmar(g: ScreenGeometry, stageMinPx: number): number {
  return Math.min(marToLogmar((CONTRAST_SIZE_DEG * 60) / 5), largestFittingLogmar(g, stageMinPx));
}

/** Best value each test can measure on this setup (same unit as the result), or null. */
export function floorFor(test: TestId, g: ScreenGeometry): number | null {
  if (test === "acuity") return Math.round(smallestLogmar(g) * 1000) / 1000;
  if (test === "contrast") return Math.round(weberToLogCS(minWeber()) * 100) / 100;
  if (test === "stereo") return Math.round(stereoFloorArcsec(g));
  return null;
}

/** Combine runs: numeric tests average; Worth keeps each size's category when runs agree. */
export function combineRuns(test: TestId, runs: RunRecord[]): { result: number | string; runDiff: number | null } {
  if (test === "worth4") {
    const parts = runs.map((r) => String(r.result).split("/"));
    const merged = parts[0].map((c, i) => (parts.every((p) => p[i] === c) ? c : "unclear"));
    return { result: merged.join("/"), runDiff: null };
  }
  const values = runs.map((r) => Number(r.result));
  const digits = test === "stereo" ? 1 : test === "balance" ? 100 : 1000;
  const round = (v: number) => Math.round(v * digits) / digits;
  return { result: round(mean(values)), runDiff: values.length === 2 ? round(values[1] - values[0]) : null };
}

/** Stereo runs are in pixels; stored results are in arc seconds. */
export function stereoRunToArcsec(run: RunRecord, g: ScreenGeometry): RunRecord {
  return { ...run, result: Math.round(pxToArcsec(Number(run.result), g)) };
}

export function buildResult(args: {
  test: TestId;
  eye: TestEye;
  mode: TestMode;
  device: DeviceCalibration;
  glassesCal: GlassesCalibration | null;
  runs: RunRecord[];
  at?: Date;
}): EyeTestResult {
  const info = TEST_INFO[args.test];
  const g = geometryOf(args.device);
  const { result, runDiff } = combineRuns(args.test, args.runs);
  return {
    v: 1,
    at: (args.at ?? new Date()).toISOString(),
    test: args.test,
    methodVersion: info.methodVersion,
    eye: args.eye,
    mode: args.mode,
    deviceType: args.device.deviceType,
    cssPxPerMm: args.device.cssPxPerMm,
    dpr: args.device.dpr,
    distanceMm: args.device.distanceMm,
    glasses: info.glasses,
    glassesCal: info.glasses ? args.glassesCal : null,
    result,
    unit: info.unit,
    floor: floorFor(args.test, g),
    runDiff,
    trialCount: args.runs.reduce((n, r) => n + r.trials.length, 0),
    runs: args.runs,
    note: null,
  };
}

/* ---------- display ---------- */

export const WORTH_LABELS: Record<WorthCategory, string> = {
  fusion: "Both eyes together (4 dots)",
  "suppress-left": "Left eye switched off (right eye only)",
  "suppress-right": "Right eye switched off (left eye only)",
  diplopia: "Double vision (5 dots)",
  unclear: "No clear answer",
};

export const EYE_LABEL: Record<TestEye, string> = { right: "Right eye", left: "Left eye", both: "Both eyes" };

export function formatResult(r: Pick<EyeTestResult, "test" | "result">): { main: string; extra: string[] } {
  const v = r.result;
  if (r.test === "acuity" && typeof v === "number") {
    return { main: `${v.toFixed(2)} logMAR`, extra: [`Snellen ${logmarToSnellen(v, 6)} (${logmarToSnellen(v, 20)})`, `Decimal ${logmarToDecimal(v).toFixed(2)}`] };
  }
  if (r.test === "contrast" && typeof v === "number") return { main: `${v.toFixed(2)} logCS`, extra: [`Weakest contrast seen: ${(10 ** -v * 100).toFixed(1)} %`] };
  if (r.test === "stereo" && typeof v === "number") return { main: `${Math.round(v)} arcsec`, extra: [] };
  if (r.test === "balance" && typeof v === "number") return { main: `${Math.round(v * 100)} %`, extra: ["Stronger eye's contrast at which both eyes are seen equally often"] };
  if (r.test === "worth4") {
    const [near, far] = String(v).split("/") as WorthCategory[];
    return { main: WORTH_LABELS[near] ?? String(v), extra: [`Near (large pattern): ${WORTH_LABELS[near] ?? near}`, `Distance (small pattern): ${WORTH_LABELS[far] ?? far}`] };
  }
  return { main: String(v), extra: [] };
}

export function formatFloor(test: TestId, floor: number | null): string | null {
  if (floor === null) return null;
  if (test === "acuity") return `Best measurable on this setup: ${floor.toFixed(2)} logMAR`;
  if (test === "contrast") return `Best measurable on this setup: ${floor.toFixed(2)} logCS`;
  if (test === "stereo") return `Smallest measurable on this setup: ${floor} arcsec (1 screen pixel)`;
  return null;
}

export const DEFAULT_DISTANCE_CM: Record<DeviceCalibration["deviceType"], number> = { phone: 40, tablet: 40, laptop: 50, desktop: 60 };
