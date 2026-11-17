import {
  BOUNDS,
  DEFAULT_PROFILE,
  HISTORY_LIMIT,
  SPEED_UP_EVERY_OPTIONS_MS,
  clamp,
  type Eye,
  type Profile,
  type SessionRecord,
} from "./adaptation";

export const STORAGE_KEY = "amblyotetris.profile.v1";

/** The subset of the Web Storage API we use, so tests can pass an in-memory store. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null; // storage can throw when blocked by privacy settings
  }
}

const num = (v: unknown, fallback: number, min: number, max: number): number =>
  typeof v === "number" && Number.isFinite(v) ? clamp(v, min, max) : fallback;
/** Snap to the nearest allowed speed-up interval; older saves without one get the default. */
const speedUpEvery = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v)
    ? SPEED_UP_EVERY_OPTIONS_MS.reduce((best, o) => (Math.abs(o - v) < Math.abs(best - v) ? o : best), SPEED_UP_EVERY_OPTIONS_MS[0])
    : DEFAULT_PROFILE.speedUpEveryMs;
const isEye = (v: unknown): v is Eye => v === "left" || v === "right";

function sanitizeRecord(r: unknown): SessionRecord | null {
  if (!r || typeof r !== "object") return null;
  const o = r as Record<string, unknown>;
  if (typeof o.at !== "string") return null;
  const verdict = o.verdict === "good" || o.verdict === "steady" || o.verdict === "tough" ? o.verdict : null;
  if (!verdict) return null;
  return {
    at: o.at,
    speed: num(o.speed, DEFAULT_PROFILE.speed, BOUNDS.speed.min, BOUNDS.speed.max),
    complexity: num(o.complexity, DEFAULT_PROFILE.complexity, BOUNDS.complexity.min, BOUNDS.complexity.max),
    fellowContrast: num(o.fellowContrast, DEFAULT_PROFILE.fellowContrast, BOUNDS.fellowContrast.min, BOUNDS.fellowContrast.max),
    score: num(o.score, 0, 0, Number.MAX_SAFE_INTEGER),
    lines: num(o.lines, 0, 0, 100000),
    elapsedMs: num(o.elapsedMs, 0, 0, 24 * 3600 * 1000),
    toppedOut: o.toppedOut === true,
    performance: num(o.performance, 0, 0, 1),
    verdict,
  };
}

/** Accept anything; return a valid, in-bounds profile (defaults fill the gaps). */
export function sanitizeProfile(raw: unknown): Profile {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PROFILE, history: [] };
  const o = raw as Record<string, unknown>;
  const history = Array.isArray(o.history)
    ? o.history.map(sanitizeRecord).filter((r): r is SessionRecord => r !== null).slice(-HISTORY_LIMIT)
    : [];
  return {
    v: 1,
    speed: Math.round(num(o.speed, DEFAULT_PROFILE.speed, BOUNDS.speed.min, BOUNDS.speed.max)),
    complexity: Math.round(num(o.complexity, DEFAULT_PROFILE.complexity, BOUNDS.complexity.min, BOUNDS.complexity.max)),
    fellowContrast:
      Math.round(num(o.fellowContrast, DEFAULT_PROFILE.fellowContrast, BOUNDS.fellowContrast.min, BOUNDS.fellowContrast.max) * 100) / 100,
    speedUpEveryMs: speedUpEvery(o.speedUpEveryMs),
    speedUpStep: Math.round(num(o.speedUpStep, DEFAULT_PROFILE.speedUpStep, BOUNDS.speedUpStep.min, BOUNDS.speedUpStep.max)),
    weakEye: isEye(o.weakEye) ? o.weakEye : DEFAULT_PROFILE.weakEye,
    redEye: isEye(o.redEye) ? o.redEye : DEFAULT_PROFILE.redEye,
    calibrated: o.calibrated === true,
    bestScore: num(o.bestScore, 0, 0, Number.MAX_SAFE_INTEGER),
    gamesPlayed: Math.round(num(o.gamesPlayed, history.length, 0, Number.MAX_SAFE_INTEGER)),
    history,
  };
}

export function loadProfile(store: KeyValueStore | null = browserStore()): Profile {
  if (!store) return sanitizeProfile(null);
  try {
    const raw = store.getItem(STORAGE_KEY);
    return sanitizeProfile(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitizeProfile(null);
  }
}

/** Returns false if the browser refused to store (private mode, quota). */
export function saveProfile(profile: Profile, store: KeyValueStore | null = browserStore()): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(sanitizeProfile(profile)));
    return true;
  } catch {
    return false;
  }
}
