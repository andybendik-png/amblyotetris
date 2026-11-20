/**
 * Glasses calibration record and settings handed from the eye tests to the game.
 *
 * The lens colours themselves live in the game palette (`palette.red` / `palette.cyan`) and
 * which eye wears red in the game profile, so tests and game always use the same values.
 * This record only marks that a calibration was done on this device, and when.
 */
import type { KeyValueStore } from "../game/storage";
import type { GlassesCalibration } from "./types";
import { hexToRgb, rgbToHex } from "../game/palette";

export const GLASSES_KEY = "amblyotetris.glassesCal.v1";
export const PENDING_KEY = "amblyotetris.pendingSettings.v1";

function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

const HEX = /^#[0-9a-f]{6}$/;

export interface GlassesRecord extends GlassesCalibration {
  at: string;
}

export function loadGlasses(store: KeyValueStore | null = browserStore()): GlassesRecord | null {
  try {
    const o = JSON.parse(store?.getItem(GLASSES_KEY) ?? "null");
    if (!o || !HEX.test(o.red) || !HEX.test(o.cyan) || (o.redEye !== "left" && o.redEye !== "right") || typeof o.at !== "string") return null;
    return { red: o.red, cyan: o.cyan, redEye: o.redEye, at: o.at };
  } catch {
    return null;
  }
}

export function saveGlasses(r: GlassesRecord, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(GLASSES_KEY, JSON.stringify(r));
  } catch {
    /* storage blocked: calibration is asked for again next time */
  }
}

/**
 * Lens ink strength 0..1 relative to the board colour. The red ink keeps the board's red
 * channel (so it vanishes behind the red lens) and darkens green and blue by `strength`;
 * the cyan ink keeps green/blue and darkens red. Lower strength = fainter ink.
 */
export function inkFromStrength(lens: "red" | "cyan", strength: number, board: string): string {
  const [r, g, b] = hexToRgb(board);
  const k = 1 - Math.min(1, Math.max(0, strength));
  return lens === "red" ? rgbToHex([r, g * k, b * k]) : rgbToHex([r * k, g, b]);
}

export function strengthFromInk(lens: "red" | "cyan", ink: string, board: string): number {
  const i = hexToRgb(ink);
  const bd = hexToRgb(board);
  const c = lens === "red" ? 1 : 0; // a channel the ink darkens
  if (!bd[c]) return 1;
  return Math.round(Math.min(1, Math.max(0, 1 - i[c] / bd[c])) * 100) / 100;
}

/** Settings the tests ask the game to apply next time it loads (local or signed-in profile). */
export interface PendingSettings {
  fellowContrast?: number;
  redEye?: "left" | "right";
  weakEye?: "left" | "right";
}

export function loadPending(store: KeyValueStore | null = browserStore()): PendingSettings {
  try {
    const o = JSON.parse(store?.getItem(PENDING_KEY) ?? "null") ?? {};
    const out: PendingSettings = {};
    if (typeof o.fellowContrast === "number" && o.fellowContrast >= 0.1 && o.fellowContrast <= 1) out.fellowContrast = o.fellowContrast;
    if (o.redEye === "left" || o.redEye === "right") out.redEye = o.redEye;
    if (o.weakEye === "left" || o.weakEye === "right") out.weakEye = o.weakEye;
    return out;
  } catch {
    return {};
  }
}

export function addPending(p: PendingSettings, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(PENDING_KEY, JSON.stringify({ ...loadPending(store), ...p }));
  } catch {
    /* ignore */
  }
}

export function clearPending(store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(PENDING_KEY, "{}");
  } catch {
    /* ignore */
  }
}

/** Apply pending settings to a profile-like object; returns null when there is nothing to do. */
export function applyPending<T extends { fellowContrast: number; redEye: "left" | "right"; weakEye: "left" | "right" }>(profile: T, p: PendingSettings): T | null {
  if (p.fellowContrast === undefined && p.redEye === undefined && p.weakEye === undefined) return null;
  return { ...profile, ...p };
}
