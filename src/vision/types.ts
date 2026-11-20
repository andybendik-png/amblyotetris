/** Data model for the eye tests (see NOTES.md, "Eye tests"). */

export type TestId = "acuity" | "contrast" | "stereo" | "worth4" | "balance";
export const TEST_IDS: TestId[] = ["acuity", "contrast", "stereo", "worth4", "balance"];
export type TestEye = "left" | "right" | "both";
export type DeviceType = "phone" | "tablet" | "laptop" | "desktop";
export const DEVICE_TYPES: DeviceType[] = ["phone", "tablet", "laptop", "desktop"];
export type ResultUnit = "logMAR" | "logCS" | "arcsec" | "category" | "ratio";
export type TestMode = "quick" | "full";

/** Per-device screen calibration, kept in this browser only (a screen belongs to a device). */
export interface DeviceCalibration {
  v: 1;
  deviceType: DeviceType;
  cssPxPerMm: number;
  dpr: number;
  distanceMm: number;
  /** How the screen size was measured. */
  method: "diagonal" | "card";
  /** Screen diagonal entered by the user, when method is "diagonal". */
  diagonalInches: number | null;
  calibratedAt: string;
}

/** Red/cyan glasses calibration: the lens colours (also used by the game) and which eye wears red. */
export interface GlassesCalibration {
  red: string;
  cyan: string;
  redEye: "left" | "right";
}

export interface TrialRecord {
  /** Stimulus value in the test's own unit (logMAR, log Weber contrast, px disparity, fellow contrast, dot count). */
  stim: number;
  /** What the user answered ("cant" for "I can't see it"). */
  answer: string;
  correct: boolean;
}

export interface RunRecord {
  result: number | string;
  trials: TrialRecord[];
}

export interface EyeTestResult {
  v: 1;
  /** Client time, ISO 8601. */
  at: string;
  test: TestId;
  methodVersion: number;
  eye: TestEye;
  mode: TestMode;
  deviceType: DeviceType;
  cssPxPerMm: number;
  dpr: number;
  distanceMm: number;
  glasses: boolean;
  glassesCal: GlassesCalibration | null;
  /** Final value: mean of the runs for numeric tests, the category for Worth 4-dot. */
  result: number | string;
  unit: ResultUnit;
  /** Best value the screen setup could measure (same unit), or null. */
  floor: number | null;
  /** Difference between run 2 and run 1 in full mode, else null. */
  runDiff: number | null;
  /** Total trials over all runs. */
  trialCount: number;
  runs: RunRecord[];
  note: string | null;
}

/** Stored result with its id (Firestore doc id or local id). */
export interface StoredResult extends EyeTestResult {
  id: string;
}

export const TEST_INFO: Record<TestId, { name: string; unit: ResultUnit; glasses: boolean; methodVersion: number }> = {
  acuity: { name: "Visual acuity", unit: "logMAR", glasses: false, methodVersion: 1 },
  contrast: { name: "Contrast sensitivity", unit: "logCS", glasses: false, methodVersion: 1 },
  stereo: { name: "Stereo vision", unit: "arcsec", glasses: true, methodVersion: 1 },
  worth4: { name: "Four-dot fusion", unit: "category", glasses: true, methodVersion: 1 },
  balance: { name: "Eye balance", unit: "ratio", glasses: true, methodVersion: 1 },
};
