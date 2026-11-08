import type { KeyValueStore } from "./storage";

/**
 * Every game colour, as #rrggbb. `red`/`cyan` are the two lens inks: whichever one the
 * weaker eye should see is used for the falling piece, the other for the stack.
 * `piece`/`stack` are optional overrides (null = follow the lens inks).
 */
export interface Palette {
  red: string;
  cyan: string;
  background: string;
  board: string;
  piece: string | null;
  stack: string | null;
}

export const DEFAULT_PALETTE: Palette = {
  red: "#e84a4a",
  cyan: "#4ae8e8",
  background: "#e8e8e8",
  board: "#e8e8e8",
  piece: null,
  stack: null,
};

export const PALETTE_KEY = "amblyotetris.colors.v1";
/** Colours are device-local (the shared Firestore rules allow no extra fields); one entry per signed-in uid. */
export const paletteKey = (uid?: string | null) => (uid ? `${PALETTE_KEY}.${uid}` : PALETTE_KEY);

const HEX = /^#[0-9a-f]{6}$/;
const hex = (v: unknown, fallback: string): string => (typeof v === "string" && HEX.test(v.toLowerCase()) ? v.toLowerCase() : fallback);
const optHex = (v: unknown): string | null => (typeof v === "string" && HEX.test(v.toLowerCase()) ? v.toLowerCase() : null);

export function sanitizePalette(raw: unknown): Palette {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    red: hex(o.red, DEFAULT_PALETTE.red),
    cyan: hex(o.cyan, DEFAULT_PALETTE.cyan),
    background: hex(o.background, DEFAULT_PALETTE.background),
    board: hex(o.board, DEFAULT_PALETTE.board),
    piece: optHex(o.piece),
    stack: optHex(o.stack),
  };
}

function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** A signed-in user without their own colours yet starts from this device's guest colours. */
export function loadPalette(uid?: string | null, store: KeyValueStore | null = browserStore()): Palette {
  try {
    const raw = store?.getItem(paletteKey(uid)) ?? (uid ? store?.getItem(paletteKey(null)) : null);
    return sanitizePalette(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitizePalette(null);
  }
}

export function savePalette(p: Palette, uid?: string | null, store: KeyValueStore | null = browserStore()): boolean {
  if (!store) return false;
  try {
    store.setItem(paletteKey(uid), JSON.stringify(sanitizePalette(p)));
    return true;
  } catch {
    return false;
  }
}

export type Rgb = [number, number, number];
export const hexToRgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
export const rgbToHex = (c: Rgb): string => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
export const rgbCss = (c: Rgb): string => `rgb(${c.map(Math.round).join(", ")})`;
