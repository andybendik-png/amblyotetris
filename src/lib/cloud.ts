/**
 * Per-user cloud progress. One document per Firebase Auth uid:
 *   amblyotetrisPlayers/{uid}
 * The trial clock (trialStartedAt) is a server timestamp set on create and never
 * changed by the client; Firestore rules enforce that and block saves after the trial.
 */
import type { Profile } from "../game/adaptation";
import { sanitizeProfile } from "../game/storage";
import { sanitizePalette, type Palette } from "../game/palette";

export const PLAYERS = "amblyotetrisPlayers";

export const PROFILE_FIELDS = [
  "v",
  "speed",
  "complexity",
  "fellowContrast",
  "speedUpEveryMs",
  "speedUpStep",
  "weakEye",
  "redEye",
  "calibrated",
  "bestScore",
  "gamesPlayed",
  "history",
] as const;

/**
 * The shared Firestore rules (deployed from the hub repo) require `mode` on every save.
 * The game is glasses-only, so every save carries the one glasses value.
 */
export const DOC_MODE = "dichoptic";

/** Plain-data profile fields for a Firestore write (sanitized, bounded). */
export function profileToDoc(profile: Profile): Record<string, unknown> {
  const p = sanitizeProfile(profile);
  const out: Record<string, unknown> = {};
  for (const k of PROFILE_FIELDS) out[k] = p[k];
  out.mode = DOC_MODE;
  // Firestore stores whole numbers as integers; keep the counters integral.
  out.bestScore = Math.round(p.bestScore);
  out.history = p.history.map((r) => ({ ...r, score: Math.round(r.score), lines: Math.round(r.lines) }));
  return out;
}

export interface CloudPlayer {
  profile: Profile;
  trialStartedAtMs: number;
  entitled: boolean;
  /** Saved colours, or null when the document has none yet. */
  colors: Palette | null;
}

/** The optional `colors` map (shared rules: six keys, strings up to 16 chars, piece/stack may be null). */
export function paletteToDoc(p: Palette): Palette {
  return sanitizePalette(p);
}

/** Read a document's data. `trialStartedAt` may be a Firestore Timestamp, Date or ms number. */
export function docToPlayer(data: Record<string, unknown> | undefined | null): CloudPlayer | null {
  if (!data) return null;
  const t = data.trialStartedAt as { toMillis?: () => number } | Date | number | null | undefined;
  let ms: number | null = null;
  if (typeof t === "number") ms = t;
  else if (t instanceof Date) ms = t.getTime();
  else if (t && typeof t.toMillis === "function") ms = t.toMillis();
  if (ms === null || !Number.isFinite(ms)) return null;
  return {
    profile: sanitizeProfile(data),
    trialStartedAtMs: ms, entitled: data.entitled === true,
    colors: data.colors && typeof data.colors === "object" ? sanitizePalette(data.colors) : null,
  };
}
