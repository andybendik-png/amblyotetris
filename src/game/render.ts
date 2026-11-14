import { COLS, HIDDEN_ROWS, VISIBLE_ROWS, cellsOf, type Game, type GameSnapshot } from "./engine";
import { SHAPES, type PieceType } from "./pieces";
import type { Eye } from "./adaptation";
import { DEFAULT_PALETTE, hexToRgb, rgbCss, type Palette } from "./palette";

/**
 * Red/cyan glasses on a grey field. Default colours are rgb(R, G, G): the red channel is
 * what the eye behind the red lens sees, green/blue what the eye behind the cyan lens sees.
 * The falling piece differs from the grey only for the weaker eye; the stack differs from
 * the grey only for the stronger eye, scaled by `fellowContrast`. No grid, no outlines.
 * All colours can be changed by the user (`Palette`).
 */

export interface ViewOptions {
  weakEye: Eye;
  /** Which eye wears the red lens. */
  redEye: Eye;
  /** 0..1, how far the stack stands out from the grey for the stronger eye. */
  fellowContrast: number;
  /** User colours; defaults to DEFAULT_PALETTE. */
  palette?: Palette;
}

/** Field grey (#e8e8e8), the same for both eyes. */
export const FIELD_GREY = 232 / 255;
/** Brightness the piece and stack drop to, for the eye that should see them. */
export const INK = 0.29;
/** How long cleared rows flash white (game time). */
export const CLEAR_FLASH_MS = 140;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Colour with brightness `weak` for the weaker eye and `fellow` for the stronger eye (0..1). */
export function eyeColor(view: Pick<ViewOptions, "weakEye" | "redEye">, weak: number, fellow: number): string {
  const weakIsRed = view.weakEye === view.redEye;
  const r = Math.round(clamp01(weakIsRed ? weak : fellow) * 255);
  const gb = Math.round(clamp01(weakIsRed ? fellow : weak) * 255);
  return `rgb(${r}, ${gb}, ${gb})`;
}

export const FIELD_COLOR = "rgb(232, 232, 232)";

const pal = (view: Pick<ViewOptions, "palette">) => view.palette ?? DEFAULT_PALETTE;

export function boardColor(view: Pick<ViewOptions, "palette"> = {}): string {
  return rgbCss(hexToRgb(pal(view).board));
}

export function backgroundColor(view: Pick<ViewOptions, "palette"> = {}): string {
  return rgbCss(hexToRgb(pal(view).background));
}

/** Falling piece: the lens ink the weaker eye sees (or the user's override). */
export function pieceColor(view: Omit<ViewOptions, "fellowContrast"> & { fellowContrast?: number }): string {
  const p = pal(view);
  return rgbCss(hexToRgb(p.piece ?? p[pieceTint(view).piece]));
}

/** Stack: the other lens ink (or override), blended toward the board colour by `contrast`. */
export function stackColor(view: ViewOptions, contrast = view.fellowContrast): string {
  const p = pal(view);
  const ink = hexToRgb(p.stack ?? p[pieceTint(view).stack]);
  const board = hexToRgb(p.board);
  const k = clamp01(contrast);
  return rgbCss([0, 1, 2].map((i) => board[i] + (ink[i] - board[i]) * k) as [number, number, number]);
}

/** How the piece looks without glasses: lowering the red channel reads as cyan, and vice versa. */
export function pieceTint(view: Pick<ViewOptions, "weakEye" | "redEye">): { piece: "red" | "cyan"; stack: "red" | "cyan" } {
  const weakIsRed = view.weakEye === view.redEye;
  return weakIsRed ? { piece: "cyan", stack: "red" } : { piece: "red", stack: "cyan" };
}

/** Size the canvas backing store to its CSS box at device pixel ratio. */
function fitCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return ctx;
}

/** Cells overlap by a fraction of a pixel so adjacent cells merge into one solid shape. */
function fillCells(ctx: CanvasRenderingContext2D, cells: [number, number][], size: number, color: string) {
  if (!cells.length) return;
  ctx.fillStyle = color;
  for (const [c, r] of cells) ctx.fillRect(c * size, r * size, size + 0.75, size + 0.75);
}

export function drawBoard(canvas: HTMLCanvasElement, s: GameSnapshot, view: ViewOptions, clear: Game["lastClear"]): void {
  const ctx = fitCanvas(canvas);
  if (!ctx) return;
  const size = canvas.width / COLS;

  ctx.fillStyle = boardColor(view);
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const stack: [number, number][] = [];
  for (let y = HIDDEN_ROWS; y < HIDDEN_ROWS + VISIBLE_ROWS; y++) {
    for (let x = 0; x < COLS; x++) if (s.board[y * COLS + x]) stack.push([x, y - HIDDEN_ROWS]);
  }
  fillCells(ctx, stack, size, stackColor(view));

  if (clear && s.elapsedMs - clear.atMs < CLEAR_FLASH_MS) {
    ctx.save();
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = "rgb(255, 255, 255)";
    for (const y of clear.rows) if (y >= HIDDEN_ROWS) ctx.fillRect(0, (y - HIDDEN_ROWS) * size, canvas.width, size);
    ctx.restore();
  }

  if (s.active && s.status !== "over") {
    const cells = cellsOf(s.active)
      .filter(([, y]) => y >= HIDDEN_ROWS)
      .map(([x, y]): [number, number] => [x, y - HIDDEN_ROWS]);
    fillCells(ctx, cells, size, pieceColor(view));
  }
}

/** Next-piece preview: the shape centred on the board colour, in the weaker eye's piece colour. */
export function drawNext(canvas: HTMLCanvasElement, type: PieceType | undefined, view: ViewOptions): void {
  const ctx = fitCanvas(canvas);
  if (!ctx) return;
  ctx.fillStyle = boardColor(view);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!type) return;
  const cells = SHAPES[type][0];
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX + 1;
  const h = Math.max(...ys) - minY + 1;
  const size = Math.min(canvas.width, canvas.height) / 4.6;
  const ox = (canvas.width - w * size) / 2;
  const oy = (canvas.height - h * size) / 2;
  ctx.save();
  ctx.translate(ox, oy);
  fillCells(ctx, cells.map(([x, y]): [number, number] => [x - minX, y - minY]), size, pieceColor(view));
  ctx.restore();
}
