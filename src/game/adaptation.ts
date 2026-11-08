/**
 * Adaptive progression: a transparent rule that tunes the next game from how the
 * last one went. It measures game performance only (line rate and survival).
 */

export type Mode = "ordinary" | "dichoptic";
export type Eye = "left" | "right";
export type Verdict = "good" | "steady" | "tough";

export const BOUNDS = {
  speed: { min: 1, max: 12, step: 1 },
  complexity: { min: 1, max: 5, step: 1 },
  /** Contrast shown to the stronger eye in dichoptic mode (weaker eye is always 100%). */
  fellowContrast: { min: 0.1, max: 1, step: 0.05 },
} as const;

export const THRESHOLDS = {
  /** Performance at or above this, without topping out, makes the next game harder. */
  good: 0.85,
  /** Performance below this makes the next game easier. */
  tough: 0.5,
  /** Topping out before this share of the round also makes the next game easier. */
  earlyTopOut: 0.5,
} as const;

export const HISTORY_LIMIT = 30;

export interface SessionRecord {
  at: string;
  mode: Mode;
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
  complexity: number;
  fellowContrast: number;
  mode: Mode;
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
  mode: "ordinary",
  weakEye: "left",
  redEye: "left",
  calibrated: false,
  bestScore: 0,
  gamesPlayed: 0,
  history: [],
};

export interface GameResult {
  mode: Mode;
  speed: number;
  complexity: number;
  fellowContrast: number;
  score: number;
  lines: number;
  elapsedMs: number;
  roundMs: number;
  toppedOut: boolean;
}

export interface Evaluation {
  /** 0..1 combined score. */
  performance: number;
  linesPerMinute: number;
  targetLinesPerMinute: number;
  /** Share of the round survived, 0..1. */
  survival: number;
  verdict: Verdict;
}

export interface Change {
  key: "speed" | "complexity" | "fellowContrast";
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
  const survival = r.toppedOut ? clamp(r.elapsedMs / r.roundMs, 0, 1) : 1;
  const performance = round2(0.6 * Math.min(1, linesPerMinute / target) + 0.4 * survival);

  let verdict: Verdict = "steady";
  if (!r.toppedOut && performance >= THRESHOLDS.good) verdict = "good";
  else if (performance < THRESHOLDS.tough || (r.toppedOut && survival < THRESHOLDS.earlyTopOut)) verdict = "tough";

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

  const changes: Change[] = [stepValue("speed", profile.speed, dir), stepValue("complexity", profile.complexity, dir)];
  // Eye balance only adapts from dichoptic games; ordinary games never touch it.
  if (result.mode === "dichoptic") changes.push(stepValue("fellowContrast", profile.fellowContrast, dir));

  const record: SessionRecord = {
    at: now.toISOString(),
    mode: result.mode,
    speed: result.speed,
    complexity: result.complexity,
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
    next: { ...a.next, speed: profile.speed, complexity: profile.complexity, fellowContrast: profile.fellowContrast },
    changes: [],
  };
}
