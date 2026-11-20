/**
 * Validation and local storage of eye-test results and device calibration.
 * Signed-in users' results also go to Firestore (src/lib/eyeTestsCloud.ts);
 * guests keep them in this browser.
 */
import type { KeyValueStore } from "../game/storage";
import {
  DEVICE_TYPES, TEST_IDS, TEST_INFO,
  type DeviceCalibration, type EyeTestResult, type GlassesCalibration, type RunRecord, type StoredResult, type TrialRecord,
} from "./types";

export const DEVICE_KEY = "amblyotetris.device.v1";
export const RESULTS_KEY = "amblyotetris.eyeTests.v1";
export const MAX_TRIALS_PER_RUN = 80;
export const MAX_RUNS = 2;
export const MAX_NOTE = 500;
export const MAX_LOCAL_RESULTS = 500;

const HEX = /^#[0-9a-f]{6}$/i;
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/* ---------- device calibration ---------- */

export function sanitizeDevice(raw: unknown): DeviceCalibration | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!DEVICE_TYPES.includes(o.deviceType as never)) return null;
  if (!fin(o.cssPxPerMm) || o.cssPxPerMm < 1 || o.cssPxPerMm > 40) return null;
  if (!fin(o.dpr) || o.dpr <= 0 || o.dpr > 8) return null;
  if (!fin(o.distanceMm) || o.distanceMm < 150 || o.distanceMm > 6000) return null;
  if (typeof o.calibratedAt !== "string") return null;
  return {
    v: 1,
    deviceType: o.deviceType as DeviceCalibration["deviceType"],
    cssPxPerMm: o.cssPxPerMm,
    dpr: o.dpr,
    distanceMm: Math.round(o.distanceMm),
    method: o.method === "card" ? "card" : "diagonal",
    diagonalInches: fin(o.diagonalInches) ? o.diagonalInches : null,
    calibratedAt: o.calibratedAt,
  };
}

export function loadDevice(store: KeyValueStore | null = browserStore()): DeviceCalibration | null {
  try {
    const raw = store?.getItem(DEVICE_KEY);
    return raw ? sanitizeDevice(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveDevice(d: DeviceCalibration, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(DEVICE_KEY, JSON.stringify(d));
  } catch {
    /* storage full or blocked */
  }
}

/* ---------- results ---------- */

function sanitizeTrial(raw: unknown): TrialRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!fin(o.stim) || typeof o.answer !== "string" || typeof o.correct !== "boolean") return null;
  return { stim: o.stim, answer: o.answer.slice(0, 16), correct: o.correct };
}

function sanitizeRun(raw: unknown): RunRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const result = fin(o.result) ? o.result : typeof o.result === "string" ? o.result.slice(0, 32) : null;
  if (result === null || !Array.isArray(o.trials)) return null;
  const trials = o.trials.slice(0, MAX_TRIALS_PER_RUN).map(sanitizeTrial);
  if (trials.some((t) => t === null)) return null;
  return { result, trials: trials as TrialRecord[] };
}

export function sanitizeGlassesCal(raw: unknown): GlassesCalibration | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.red !== "string" || !HEX.test(o.red) || typeof o.cyan !== "string" || !HEX.test(o.cyan)) return null;
  if (o.redEye !== "left" && o.redEye !== "right") return null;
  return { red: o.red.toLowerCase(), cyan: o.cyan.toLowerCase(), redEye: o.redEye };
}

/** Accept anything; return a valid result or null. */
export function sanitizeResult(raw: unknown): EyeTestResult | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!TEST_IDS.includes(o.test as never)) return null;
  const test = o.test as EyeTestResult["test"];
  if (typeof o.at !== "string" || Number.isNaN(Date.parse(o.at))) return null;
  if (o.eye !== "left" && o.eye !== "right" && o.eye !== "both") return null;
  if (!DEVICE_TYPES.includes(o.deviceType as never)) return null;
  if (!fin(o.methodVersion) || !fin(o.cssPxPerMm) || !fin(o.dpr) || !fin(o.distanceMm)) return null;
  if (!Array.isArray(o.runs) || o.runs.length < 1 || o.runs.length > MAX_RUNS) return null;
  const runs = o.runs.map(sanitizeRun);
  if (runs.some((r) => r === null)) return null;
  const result = fin(o.result) ? o.result : typeof o.result === "string" ? o.result.slice(0, 32) : null;
  if (result === null) return null;
  const glasses = o.glasses === true;
  return {
    v: 1,
    at: o.at,
    test,
    methodVersion: o.methodVersion,
    eye: o.eye,
    mode: o.mode === "full" ? "full" : "quick",
    deviceType: o.deviceType as EyeTestResult["deviceType"],
    cssPxPerMm: o.cssPxPerMm,
    dpr: o.dpr,
    distanceMm: o.distanceMm,
    glasses,
    glassesCal: glasses ? sanitizeGlassesCal(o.glassesCal) : null,
    result,
    unit: TEST_INFO[test].unit,
    floor: fin(o.floor) ? o.floor : null,
    runDiff: fin(o.runDiff) ? o.runDiff : null,
    trialCount: (runs as RunRecord[]).reduce((n, r) => n + r.trials.length, 0),
    runs: runs as RunRecord[],
    note: typeof o.note === "string" && o.note.trim() ? o.note.slice(0, MAX_NOTE) : null,
  };
}

export function loadLocalResults(store: KeyValueStore | null = browserStore()): StoredResult[] {
  try {
    const raw = store?.getItem(RESULTS_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    const out: StoredResult[] = [];
    for (const item of arr) {
      const r = sanitizeResult(item);
      const id = (item as { id?: unknown })?.id;
      if (r && typeof id === "string") out.push({ ...r, id });
    }
    return out;
  } catch {
    return [];
  }
}

function writeLocal(results: StoredResult[], store: KeyValueStore | null) {
  try {
    store?.setItem(RESULTS_KEY, JSON.stringify(results.slice(-MAX_LOCAL_RESULTS)));
  } catch {
    /* storage full or blocked */
  }
}

export function addLocalResult(r: EyeTestResult, store: KeyValueStore | null = browserStore()): StoredResult {
  const stored: StoredResult = { ...r, id: `local-${Date.parse(r.at)}-${Math.random().toString(36).slice(2, 8)}` };
  writeLocal([...loadLocalResults(store), stored], store);
  return stored;
}

export function setLocalNote(id: string, note: string, store: KeyValueStore | null = browserStore()): void {
  const all = loadLocalResults(store).map((r) => (r.id === id ? { ...r, note: note.trim() ? note.slice(0, MAX_NOTE) : null } : r));
  writeLocal(all, store);
}

export function removeLocalResults(ids: string[], store: KeyValueStore | null = browserStore()): void {
  writeLocal(loadLocalResults(store).filter((r) => !ids.includes(r.id)), store);
}
