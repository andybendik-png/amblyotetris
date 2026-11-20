/**
 * Stimulus drawing. All sizes are in device pixels: canvases are sized to their CSS box ×
 * devicePixelRatio so one canvas pixel is one screen pixel.
 */
import { createRng } from "../game/rng";
import { hexToRgb } from "../game/palette";

type RGB = [number, number, number];

/* ---------- contrast with bit-stealing ---------- */

/** sRGB (0..255) → linear light (0..1), IEC 61966-2-1. */
export function srgbToLinear(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

const luminance = ([r, g, b]: RGB) => 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);

export const CONTRAST_BG: RGB = [255, 255, 255];

/**
 * The colour closest to a target Weber contrast (dark symbol on `bg`), using "bit-stealing"
 * (Tyler 1997): the R, G and B channels may differ by one step, which gives luminance
 * steps several times finer than plain grey. Assumes an sRGB-calibrated display.
 */
export function contrastColor(weber: number, bg: RGB = CONTRAST_BG): { rgb: RGB; weber: number } {
  const yb = luminance(bg);
  const target = yb * (1 - Math.min(1, Math.max(0, weber)));
  // Grey level with the nearest luminance, then search ±1 per channel.
  let grey = 0;
  for (let v = 0; v <= 255; v++) if (Math.abs(srgbToLinear(v) - target) < Math.abs(srgbToLinear(grey) - target)) grey = v;
  let best: RGB = [grey, grey, grey];
  let bestErr = Infinity;
  for (let dr = -1; dr <= 1; dr++)
    for (let dg = -1; dg <= 1; dg++)
      for (let db = -1; db <= 1; db++) {
        const c: RGB = [grey + dr, grey + dg, grey + db].map((x) => Math.min(255, Math.max(0, x))) as RGB;
        const err = Math.abs(luminance(c) - target);
        if (err < bestErr) {
          bestErr = err;
          best = c;
        }
      }
  return { rgb: best, weber: 1 - luminance(best) / yb };
}

/** Smallest non-zero Weber contrast the bit-stealing palette can show on `bg`. */
export function minWeber(bg: RGB = CONTRAST_BG): number {
  const yb = luminance(bg);
  let min = 1;
  for (let dr = 0; dr <= 2; dr++)
    for (let dg = 0; dg <= 2; dg++)
      for (let db = 0; db <= 2; db++) {
        if (!dr && !dg && !db) continue;
        const w = 1 - luminance([bg[0] - dr, bg[1] - dg, bg[2] - db]) / yb;
        if (w > 0) min = Math.min(min, w);
      }
  return min;
}

export const rgbString = ([r, g, b]: RGB) => `rgb(${r}, ${g}, ${b})`;

/* ---------- Landolt C ---------- */

/** Unit vector of a Landolt orientation (0 = gap right, counter-clockwise, screen y down). */
export function orientationVector(o: number): [number, number] {
  const a = (o * Math.PI) / 4;
  return [Math.cos(a), -Math.sin(a)];
}

/** Is (x, y), relative to the centre, inside a Landolt C with gap `g`? Outer Ø 5g, stroke g. */
export function inLandolt(x: number, y: number, g: number, orientation: number): boolean {
  const r = Math.hypot(x, y);
  if (r > 2.5 * g || r < 1.5 * g) return false;
  const [ux, uy] = orientationVector(orientation);
  const along = x * ux + y * uy;
  const across = -x * uy + y * ux;
  return !(along > 0 && Math.abs(across) < g / 2);
}

/** Draw a Landolt C with 4×4 supersampling for edge pixels. */
export function drawLandolt(ctx: CanvasRenderingContext2D, cx: number, cy: number, g: number, orientation: number, ink: string, bg: string): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const R = Math.ceil(2.5 * g) + 1;
  const mask = new Float32Array((2 * R) * (2 * R));
  for (let py = 0; py < 2 * R; py++)
    for (let px = 0; px < 2 * R; px++) {
      let hit = 0;
      for (let sy = 0; sy < 4; sy++)
        for (let sx = 0; sx < 4; sx++) if (inLandolt(px - R + (sx + 0.5) / 4 + (cx % 1) - 0.5, py - R + (sy + 0.5) / 4 + (cy % 1) - 0.5, g, orientation)) hit++;
      mask[py * 2 * R + px] = hit / 16;
    }
  const x0 = Math.floor(cx) - R;
  const y0 = Math.floor(cy) - R;
  const img = ctx.getImageData(x0, y0, 2 * R, 2 * R);
  const inkRgb = parseRgb(ink);
  for (let i = 0; i < mask.length; i++) {
    const m = mask[i];
    if (!m) continue;
    for (let c = 0; c < 3; c++) img.data[i * 4 + c] = Math.round(img.data[i * 4 + c] * (1 - m) + inkRgb[c] * m);
  }
  ctx.putImageData(img, x0, y0);
}

function parseRgb(css: string): RGB {
  if (css.startsWith("#")) return hexToRgb(css);
  const m = css.match(/\d+/g);
  return m ? (m.slice(0, 3).map(Number) as RGB) : [0, 0, 0];
}

/* ---------- dichoptic images (red/cyan glasses) ---------- */

/** Per-eye intensity masks, 0..1, row-major, one value per device pixel. */
export interface EyeMasks {
  w: number;
  h: number;
  left: Float32Array;
  right: Float32Array;
}

export interface GlassesInks {
  red: string;
  cyan: string;
  board: string;
  redEye: "left" | "right";
}

/**
 * Compose per-eye masks into one image. The ink an eye can see is the one its partner's
 * filter hides: the red-lens eye sees the cyan ink, the cyan-lens eye the red ink
 * (both calibrated to vanish for the other eye). Where both masks are set the two
 * ink offsets add, so the pixel is dark for both eyes.
 */
export function composeDichoptic(masks: EyeMasks, inks: GlassesInks): Uint8ClampedArray {
  const board = hexToRgb(inks.board);
  const redEyeInk = hexToRgb(inks.cyan);
  const cyanEyeInk = hexToRgb(inks.red);
  const forRed = inks.redEye === "left" ? masks.left : masks.right;
  const forCyan = inks.redEye === "left" ? masks.right : masks.left;
  const out = new Uint8ClampedArray(masks.w * masks.h * 4);
  for (let i = 0; i < masks.w * masks.h; i++) {
    const a = forRed[i];
    const b = forCyan[i];
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(board[c] + a * (redEyeInk[c] - board[c]) + b * (cyanEyeInk[c] - board[c]));
    out[i * 4 + 3] = 255;
  }
  return out;
}

/**
 * Random-dot stereogram (Julesz 1971). The right eye sees random dots; the left eye sees the
 * same dots with a square region moved `disparityPx` to the right (crossed disparity: the
 * square floats in front), the uncovered strip filled with new dots. Monocularly each image
 * is plain random dots.
 */
export function rdsMasks(size: number, dotPx: number, disparityPx: number, position: number, seed: number): EyeMasks {
  const rng = createRng(seed);
  const cells = Math.ceil(size / dotPx) + 1;
  const base = new Uint8Array(cells * cells).map(() => (rng() < 0.5 ? 1 : 0));
  const fresh = new Uint8Array(cells * cells).map(() => (rng() < 0.5 ? 1 : 0));
  const dot = (arr: Uint8Array, x: number, y: number) => arr[Math.floor(y / dotPx) * cells + Math.floor(x / dotPx)];
  const side = Math.round(size / 3);
  const [ux, uy] = orientationVector(position * 2);
  const rx = Math.round(size / 2 + ux * size * 0.25 - side / 2);
  const ry = Math.round(size / 2 + uy * size * 0.25 - side / 2);
  const inRegion = (x: number, y: number) => x >= rx && x < rx + side && y >= ry && y < ry + side;
  const left = new Float32Array(size * size);
  const right = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      right[i] = dot(base, x, y);
      if (inRegion(x - disparityPx, y)) left[i] = dot(base, x - disparityPx, y);
      else if (inRegion(x, y)) left[i] = dot(fresh, x, y);
      else left[i] = dot(base, x, y);
    }
  return { w: size, h: size, left, right };
}

/**
 * Worth four-dot pattern: one dot for the red-lens eye, two for the cyan-lens eye (opposite
 * each other), one for both (opposite the first). `sizePx` is the pattern's outer extent.
 */
export function worthMasks(sizePx: number, rotation: number, redEye: "left" | "right"): EyeMasks {
  const size = Math.max(8, Math.ceil(sizePx));
  const dotR = size * 0.14;
  const ring = size / 2 - dotR;
  const left = new Float32Array(size * size);
  const right = new Float32Array(size * size);
  const forRed = redEye === "left" ? left : right;
  const forCyan = redEye === "left" ? right : left;
  const roles: ("red" | "cyan" | "both")[] = ["red", "cyan", "both", "cyan"];
  for (let k = 0; k < 4; k++) {
    const a = ((k + rotation) * Math.PI) / 2 - Math.PI / 2;
    const cx = size / 2 + Math.cos(a) * ring;
    const cy = size / 2 + Math.sin(a) * ring;
    for (let y = Math.floor(cy - dotR); y <= Math.ceil(cy + dotR); y++)
      for (let x = Math.floor(cx - dotR); x <= Math.ceil(cx + dotR); x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const cover = Math.min(1, Math.max(0, dotR + 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy)));
        if (!cover) continue;
        const i = y * size + x;
        if (roles[k] !== "cyan") forRed[i] = Math.max(forRed[i], cover);
        if (roles[k] !== "red") forCyan[i] = Math.max(forCyan[i], cover);
      }
  }
  return { w: size, h: size, left, right };
}

/** Two Landolt Cs at the same place, one per eye, with their own contrasts (eye balance). */
export function balanceMasks(g: number, weakEye: "left" | "right", weakOrientation: number, fellowOrientation: number, fellowContrast: number): EyeMasks {
  const size = Math.ceil(5 * g) + 4;
  const c = size / 2;
  const left = new Float32Array(size * size);
  const right = new Float32Array(size * size);
  const weak = weakEye === "left" ? left : right;
  const fellow = weakEye === "left" ? right : left;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let hw = 0;
      let hf = 0;
      for (let s = 0; s < 4; s++) {
        const sx = x + 0.25 + (s % 2) * 0.5 - c;
        const sy = y + 0.25 + Math.floor(s / 2) * 0.5 - c;
        if (inLandolt(sx, sy, g, weakOrientation)) hw++;
        if (inLandolt(sx, sy, g, fellowOrientation)) hf++;
      }
      weak[y * size + x] = hw / 4;
      fellow[y * size + x] = (hf / 4) * fellowContrast;
    }
  return { w: size, h: size, left, right };
}

/** Size a canvas's backing store to its CSS box × devicePixelRatio; returns the context. */
export function fitCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** Paint masks centred on a canvas over the board colour. */
export function paintMasks(ctx: CanvasRenderingContext2D, masks: EyeMasks, inks: GlassesInks): void {
  const { width: W, height: H } = ctx.canvas;
  ctx.fillStyle = inks.board;
  ctx.fillRect(0, 0, W, H);
  const img = new ImageData(composeDichoptic(masks, inks) as Uint8ClampedArray<ArrayBuffer>, masks.w, masks.h);
  ctx.putImageData(img, Math.round((W - masks.w) / 2), Math.round((H - masks.h) / 2));
}
