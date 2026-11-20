/**
 * The five eye-test procedures as plain state machines (no DOM), so the staircase logic
 * is unit-tested and the UI only draws stimuli and forwards answers.
 *
 * Each file-level comment below names the published method a procedure follows.
 */
import { BestPest } from "./bestPest";
import { Staircase } from "./staircase";
import { mean } from "./stats";
import type { TrialRecord } from "./types";

export type Answer = string; // orientation "0".."7", dot count "2".."5", or "cant"
export const CANT = "cant";

/** 8 Landolt C orientations, 0 = gap right, counter-clockwise in 45° steps. */
export const ORIENTATIONS = 8;

export type Stimulus =
  | { kind: "landolt"; logmar: number; weber: number; orientation: number }
  | { kind: "rds"; disparityPx: number; position: number; seed: number }
  | { kind: "worth4"; sizeDeg: number; rotation: number }
  | { kind: "balance"; logmar: number; weakOrientation: number; fellowOrientation: number; fellowContrast: number };

export interface Procedure {
  /** Current stimulus, or null when finished. */
  readonly current: Stimulus | null;
  respond(answer: Answer): void;
  readonly done: boolean;
  readonly trials: TrialRecord[];
  /** Final value for this run (number, or category string for Worth 4-dot). */
  result(): number | string;
  /** Answers offered for the current stimulus (UI may shuffle category answers). */
  readonly answers: Answer[];
}

const randInt = (n: number, rand: () => number) => Math.floor(rand() * n);

/* ------------------------------------------------------------------------------------------
 * Visual acuity — follows FrACT (Bach 1996, 2007): Landolt C, 8 orientations, Best PEST on
 * logMAR, guess rate 1/8, 24 trials, result = final Best PEST estimate in logMAR.
 * "I can't see it" counts as a wrong answer.
 * ---------------------------------------------------------------------------------------- */
export const ACUITY_TRIALS = 24;

export function acuityProcedure(range: { min: number; max: number }, rand: () => number = Math.random, trials = ACUITY_TRIALS): Procedure {
  const start = Math.min(range.max, Math.max(range.min, 0.7));
  const pest = new BestPest({ min: range.min, max: range.max, start, guess: 1 / ORIENTATIONS });
  return landoltProcedure(pest, trials, rand, (x, orientation) => ({ kind: "landolt", logmar: x, weber: 1, orientation }), (s) => (s as { logmar: number }).logmar);
}

/* ------------------------------------------------------------------------------------------
 * Contrast sensitivity — follows FrACT's contrast test (Bach 2007): a large Landolt C of fixed
 * size (2.8°, the Pelli-Robson letter size), 8 orientations, Best PEST on log10 Weber contrast,
 * guess rate 1/8, 24 trials. Result in logCS = −log10(threshold Weber contrast), the unit
 * Pelli-Robson reports. Fine grey levels use bit-stealing (see draw.ts).
 * ---------------------------------------------------------------------------------------- */
export const CONTRAST_TRIALS = 24;
export const CONTRAST_SIZE_DEG = 2.8;

export function contrastProcedure(range: { minWeber: number }, logmar: number, rand: () => number = Math.random, trials = CONTRAST_TRIALS): Procedure {
  const min = Math.log10(range.minWeber);
  const pest = new BestPest({ min, max: 0, start: Math.log10(0.3), guess: 1 / ORIENTATIONS });
  // log10(Weber) threshold → logCS
  return landoltProcedure(pest, trials, rand, (x, orientation) => ({ kind: "landolt", logmar, weber: 10 ** x, orientation }), (s) => Math.log10((s as { weber: number }).weber), (t) => -t);
}

function landoltProcedure(
  pest: BestPest,
  maxTrials: number,
  rand: () => number,
  make: (x: number, orientation: number) => Stimulus,
  stimValue: (s: Stimulus) => number,
  toResult: (threshold: number) => number = (t) => t,
): Procedure {
  const trials: TrialRecord[] = [];
  let current: Stimulus | null = make(pest.next(), randInt(ORIENTATIONS, rand));
  const answers = [...Array.from({ length: ORIENTATIONS }, (_, i) => String(i)), CANT];
  return {
    get current() { return current; },
    get done() { return current === null; },
    answers,
    trials,
    respond(answer) {
      if (!current || current.kind !== "landolt") return;
      const correct = answer === String(current.orientation);
      const x = stimValue(current);
      pest.record(x, correct);
      trials.push({ stim: Math.round(x * 1000) / 1000, answer, correct });
      current = trials.length >= maxTrials ? null : make(pest.next(), randInt(ORIENTATIONS, rand));
    },
    result: () => Math.round(toResult(pest.result()) * 1000) / 1000,
  };
}

/* ------------------------------------------------------------------------------------------
 * Stereo acuity — random-dot stereogram (Julesz 1971) with red/cyan glasses; a square in
 * crossed disparity appears in one of 4 positions (4-alternative forced choice, guess 1/4).
 * Disparity follows a Levitt (1971) 2-down/1-up staircase over whole-pixel disparities;
 * threshold = geometric mean of the disparities at the last 6 of 8 reversals (in pixels,
 * converted to arc seconds by the caller). The smallest testable value is 1 screen pixel.
 * ---------------------------------------------------------------------------------------- */
export const STEREO_LEVELS_PX = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32];
export const STEREO_POSITIONS = 4; // 0 right, 1 up, 2 left, 3 down (same keys as the Landolt C)

export function stereoProcedure(maxPx: number, rand: () => number = Math.random): Procedure {
  const levels = STEREO_LEVELS_PX.filter((p) => p <= Math.max(1, maxPx));
  const stair = new Staircase({ levels, start: Math.min(levels.length - 1, levels.indexOf(8) >= 0 ? levels.indexOf(8) : levels.length - 1), down: 2, maxReversals: 8, maxTrials: 48, useReversals: 6, initialStep: 2 });
  const trials: TrialRecord[] = [];
  const make = (): Stimulus => ({ kind: "rds", disparityPx: stair.next(), position: randInt(STEREO_POSITIONS, rand), seed: Math.floor(rand() * 2 ** 31) });
  let current: Stimulus | null = make();
  return {
    get current() { return current; },
    get done() { return current === null; },
    answers: ["0", "2", "4", "6", CANT], // right, up, left, down in Landolt orientation codes
    trials,
    respond(answer) {
      if (!current || current.kind !== "rds") return;
      const correct = answer === String(current.position * 2);
      trials.push({ stim: current.disparityPx, answer, correct });
      stair.record(correct);
      current = stair.done ? null : make();
    },
    result() {
      const r = stair.reversals.slice(-6);
      if (!r.length) return stair.threshold();
      return Math.round(10 ** mean(r.map(Math.log10)) * 100) / 100;
    },
  };
}

/* ------------------------------------------------------------------------------------------
 * Fusion / suppression — Worth four-dot test (Worth 1903) adapted to red/cyan glasses:
 * one dot seen only by the red-lens eye, two only by the cyan-lens eye, one by both eyes.
 * Shown at two sizes like the near (≈6°) and distance (≈1.25°) versions of the clinical
 * flashlight test. Reported dot count: 4 fusion, 2 = only the red-lens eye seen (cyan-lens
 * eye suppressed), 3 = only the cyan-lens eye seen, 5 = double vision.
 * Result: "<near>/<distance>" categories.
 * ---------------------------------------------------------------------------------------- */
export const WORTH_SIZES_DEG = [6, 1.25];
export type WorthCategory = "fusion" | "suppress-left" | "suppress-right" | "diplopia" | "unclear";

export function worthCategory(answer: Answer, redEye: "left" | "right"): WorthCategory {
  const cyanEye = redEye === "left" ? "right" : "left";
  if (answer === "4") return "fusion";
  if (answer === "5") return "diplopia";
  if (answer === "2") return cyanEye === "left" ? "suppress-left" : "suppress-right";
  if (answer === "3") return redEye === "left" ? "suppress-left" : "suppress-right";
  return "unclear";
}

export function worthProcedure(redEye: "left" | "right", sizes: number[] = WORTH_SIZES_DEG, rand: () => number = Math.random): Procedure {
  const trials: TrialRecord[] = [];
  let i = 0;
  const make = (): Stimulus => ({ kind: "worth4", sizeDeg: sizes[i], rotation: randInt(4, rand) });
  let current: Stimulus | null = make();
  return {
    get current() { return current; },
    get done() { return current === null; },
    answers: ["2", "3", "4", "5", CANT],
    trials,
    respond(answer) {
      if (!current || current.kind !== "worth4") return;
      trials.push({ stim: current.sizeDeg, answer, correct: answer === "4" });
      i++;
      current = i < sizes.length ? make() : null;
    },
    result: () => trials.map((t) => worthCategory(t.answer, redEye)).join("/"),
  };
}

/* ------------------------------------------------------------------------------------------
 * Interocular balance — dichoptic contrast matching in the spirit of binocular-rivalry
 * balance measures (e.g. Ding & Sperling 2006; Black et al. 2011): each eye sees a Landolt C
 * at the same place with a different orientation; the weaker eye's C stays at full contrast
 * and the fellow eye's contrast follows a Levitt 1-up/1-down staircase toward the point where
 * both are reported equally often (50 %). Not a standardised clinical test; versioned so
 * later changes stay comparable. Result: fellow-eye contrast 0.10–1.00 (the game's
 * "Eye balance" setting). Answers that match neither eye or "can't tell" are kept in the
 * trial data but do not move the staircase.
 * ---------------------------------------------------------------------------------------- */
export const BALANCE_LEVELS = Array.from({ length: 19 }, (_, i) => Math.round((0.1 + i * 0.05) * 100) / 100);
export const BALANCE_LOGMAR = 1.0;

export function balanceProcedure(rand: () => number = Math.random): Procedure {
  const stair = new Staircase({ levels: BALANCE_LEVELS, start: BALANCE_LEVELS.length - 1, down: 1, maxReversals: 10, maxTrials: 40, useReversals: 8, initialStep: 2 });
  const trials: TrialRecord[] = [];
  let shown = 0;
  const make = (): Stimulus => {
    const weak = randInt(4, rand) * 2;
    const fellow = (weak + 2 * (1 + randInt(3, rand))) % 8; // a different cardinal orientation
    return { kind: "balance", logmar: BALANCE_LOGMAR, weakOrientation: weak, fellowOrientation: fellow, fellowContrast: stair.next() };
  };
  let current: Stimulus | null = make();
  return {
    get current() { return current; },
    get done() { return current === null; },
    answers: ["0", "2", "4", "6", CANT],
    trials,
    respond(answer) {
      if (!current || current.kind !== "balance") return;
      shown++;
      const weakSeen = answer === String(current.weakOrientation);
      const fellowSeen = answer === String(current.fellowOrientation);
      // "correct" = the weaker eye's C was reported.
      trials.push({ stim: current.fellowContrast, answer, correct: weakSeen });
      // Weaker eye seen → fellow can get stronger (up = easier for the fellow = higher contrast).
      if (weakSeen) stair.record(false);
      else if (fellowSeen) stair.record(true);
      current = stair.done || shown >= 60 ? null : make();
    },
    result: () => Math.round(stair.threshold() * 100) / 100,
  };
}
