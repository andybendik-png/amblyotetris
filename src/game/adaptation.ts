/**
 * Adaptive progression: a transparent rule that tunes the next game from how the
 * last one went. It measures game performance only (line rate and how long the game lasted).
 * A game is endless: it ends only when the stack reaches the top.
 */

export type Eye = "left" | "right";
export type Verdict = "good" | "steady" | "tough";

export const BOUNDS = {
  speed: { min: 1, max: 12, step: 1 },
  /** Legacy piece-mix field, still stored because the shared Firestore rules require it. Not used in play. */
  complexity: { min: 1, max: 5, step: 1 },
  /** Contrast of the stack, which only the stronger eye sees (the falling piece is always full contrast). */
  fellowContrast: { min: 0.1, max: 1, step: 0.05 },
  /** Levels added at each in-game speed-up (player setting, not adapted). */
  speedUpStep: { min: 1, max: 3, step: 1 },
} as const;

/** Allowed in-game speed-up intervals (player setting, not adapted): 0.5, 1, 2, 3 or 5 minutes. */
export const SPEED_UP_EVERY_OPTIONS_MS = [30_000, 60_000, 120_000, 180_000, 300_000] as const;

export const THRESHOLDS = {
  /** Performance at or above this, after lasting past the early top-out, makes the next game harder. */
  good: 0.85,
  /** Performance below this makes the next game easier. */
  tough: 0.5,
  /** Topping out within this many ms always makes the next game easier. */
  earlyTopOutMs: 120_000,
  /** Lasting this long earns full survival credit. */
  fullSurvivalMs: 180_000,
} as const;

export const HISTORY_LIMIT = 30;

export interface SessionRecord {
  at: string;
  speed: number;
  complexity: number;
  fellowContrast: number;
  score: number;
  lines: number;
  elapsedMs: number;
  toppedOut: boolean;
  performance: number;
  verdict: Verdict;
}

export interface Profile {
  v: 1;
  speed: number;
  /** Legacy, fixed: pieces are always dealt from a 7-bag. Kept for the Firestore schema. */
  complexity: number;
  fellowContrast: number;
  /** In-game speed-up timer (ms) and levels per step; chosen by the player, never adapted. */
  speedUpEveryMs: number;
  speedUpStep: number;
  weakEye: Eye;
  /** Which eye wears the red lens. */
  redEye: Eye;
  calibrated: boolean;
  bestScore: number;
  gamesPlayed: number;
  history: SessionRecord[];
}

export const DEFAULT_PROFILE: Profile = {
  v: 1,
  speed: 3,
  complexity: 2,
  fellowContrast: 0.5,
  speedUpEveryMs: 60_000,
  speedUpStep: 1,
  weakEye: "left",
  redEye: "left",
  calibrated: false,
  bestScore: 0,
  gamesPlayed: 0,
  history: [],
};

export interface GameResult {
  speed: number;
  fellowContrast: number;
  score: number;
  lines: number;
  elapsedMs: number;
  toppedOut: boolean;
}

export interface Evaluation {
  /** 0..1 combined score. */
  performance: number;
  linesPerMinute: number;
  targetLinesPerMinute: number;
  /** Time lasted as a share of THRESHOLDS.fullSurvivalMs, 0..1. */
  survival: number;
  verdict: Verdict;
}

export interface Change {
  key: "speed" | "fellowContrast";
  from: number;
  to: number;
  /** True when the rule wanted to move but a bound stopped it. */
  atBound: boolean;
}

export interface Adaptation {
  evaluation: Evaluation;
  next: Profile;
  changes: Change[];
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Lines per minute expected at a starting speed. Faster games ask for a quicker rhythm. */
export function targetLinesPerMinute(speed: number): number {
  return 4 + 0.6 * (clamp(speed, BOUNDS.speed.min, BOUNDS.speed.max) - 1);
}

export function evaluate(r: GameResult): Evaluation {
  const minutes = Math.max(r.elapsedMs / 60000, 0.5); // floor avoids lucky-burst inflation
  const linesPerMinute = r.lines / minutes;
  const target = targetLinesPerMinute(r.speed);
  const survival = clamp(r.elapsedMs / THRESHOLDS.fullSurvivalMs, 0, 1);
  const performance = round2(0.6 * Math.min(1, linesPerMinute / target) + 0.4 * survival);
  const earlyTopOut = r.toppedOut && r.elapsedMs < THRESHOLDS.earlyTopOutMs;

  let verdict: Verdict = "steady";
  if (earlyTopOut || performance < THRESHOLDS.tough) verdict = "tough";
  else if (performance >= THRESHOLDS.good) verdict = "good";

  return {
    performance,
    linesPerMinute: round2(linesPerMinute),
    targetLinesPerMinute: round2(target),
    survival: round2(survival),
    verdict,
  };
}

function stepValue(key: Change["key"], from: number, dir: number): Change {
  const b = BOUNDS[key];
  const wanted = round2(from + dir * b.step);
  const to = round2(clamp(wanted, b.min, b.max));
  return { key, from, to, atBound: dir !== 0 && to !== wanted };
}

/** Pure: given the profile used for a game and its result, return the next profile. */
export function adapt(profile: Profile, result: GameResult, now: Date = new Date()): Adaptation {
  const evaluation = evaluate(result);
  const dir = evaluation.verdict === "good" ? 1 : evaluation.verdict === "tough" ? -1 : 0;

  const changes: Change[] = [
    stepValue("speed", profile.speed, dir),
    stepValue("fellowContrast", profile.fellowContrast, dir),
  ];

  const record: SessionRecord = {
    at: now.toISOString(),
    speed: result.speed,
    complexity: profile.complexity,
    fellowContrast: result.fellowContrast,
    score: result.score,
    lines: result.lines,
    elapsedMs: Math.round(result.elapsedMs),
    toppedOut: result.toppedOut,
    performance: evaluation.performance,
    verdict: evaluation.verdict,
  };

  const next: Profile = {
    ...profile,
    history: [...profile.history, record].slice(-HISTORY_LIMIT),
    bestScore: Math.max(profile.bestScore, result.score),
    gamesPlayed: profile.gamesPlayed + 1,
  };
  for (const c of changes) next[c.key] = c.to;

  return { evaluation, next, changes };
}

/**
 * Record a finished game. With `adaptive` off (guest play, or after the trial) the
 * settings stay exactly as the player chose them; only scores and history update.
 */
export function applyResult(profile: Profile, result: GameResult, adaptive: boolean, now: Date = new Date()): Adaptation {
  const a = adapt(profile, result, now);
  if (adaptive) return a;
  return {
    evaluation: a.evaluation,
    next: { ...a.next, speed: profile.speed, fellowContrast: profile.fellowContrast },
    changes: [],
  };
}
