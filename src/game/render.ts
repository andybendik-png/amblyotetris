import { COLS, HIDDEN_ROWS, VISIBLE_ROWS, cellsOf, type GameSnapshot } from "./engine";
import { ID_PIECE, SHAPES, type PieceType } from "./pieces";
import type { Eye, Mode } from "./adaptation";

export const ORDINARY_COLORS: Record<PieceType, string> = {
  I: "#2BA3B8",
  O: "#E6A93A",
  T: "#8B6BD6",
  S: "#4DAE6E",
  Z: "#E2665A",
  J: "#4A72D9",
  L: "#E58A3C",
};

export type Channel = "red" | "cyan";

export interface ViewOptions {
  mode: Mode;
  weakEye: Eye;
  redEye: Eye;
  /** 0..1, contrast of the stronger eye's layer in dichoptic mode. */
  fellowContrast: number;
}

/** Which lens colour each eye looks through, given the glasses orientation. */
export function eyeChannels(weakEye: Eye, redEye: Eye): { weak: Channel; fellow: Channel } {
  const weak: Channel = weakEye === redEye ? "red" : "cyan";
  return { weak, fellow: weak === "red" ? "cyan" : "red" };
}

/** Pure channel colour on black at a given intensity (0..1): invisible through the other lens. */
export function channelColor(channel: Channel, intensity: number): string {
  const v = Math.round(255 * Math.min(1, Math.max(0, intensity)));
  return channel === "red" ? `rgb(${v},0,0)` : `rgb(0,${v},${v})`;
}

export const DICHOPTIC_BG = "#000000";
/** Neutral grey frame seen by both eyes; gives the two views a shared anchor. */
export const DICHOPTIC_FRAME = "rgb(110,110,110)";
export const DICHOPTIC_GRID = "rgb(34,34,34)";
const ORDINARY_BG = "#F4F5F8";
const ORDINARY_GRID = "#E3E6EC";

function drawCell(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string, bevel: boolean) {
  const inset = Math.max(1, Math.round(size * 0.06));
  ctx.fillStyle = fill;
  ctx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
  if (bevel) {
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(x + inset, y + inset, size - inset * 2, Math.max(2, size * 0.14));
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(x + inset, y + size - inset - Math.max(2, size * 0.12), size - inset * 2, Math.max(2, size * 0.12));
  }
}

/** Fit a canvas to its CSS box at device pixel ratio; returns the CSS size. */
export function fitCanvas(canvas: HTMLCanvasElement): { w: number; h: number; ctx: CanvasRenderingContext2D } | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h, ctx };
}

export function drawBoard(canvas: HTMLCanvasElement, s: GameSnapshot, view: ViewOptions): void {
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { w, h, ctx } = fit;
  const cell = Math.floor(Math.min(w / COLS, h / VISIBLE_ROWS));
  const ox = Math.floor((w - cell * COLS) / 2);
  const oy = Math.floor((h - cell * VISIBLE_ROWS) / 2);
  const dich = view.mode === "dichoptic";
  const ch = eyeChannels(view.weakEye, view.redEye);

  ctx.fillStyle = dich ? DICHOPTIC_BG : ORDINARY_BG;
  ctx.fillRect(0, 0, w, h);

  // Grid
  ctx.strokeStyle = dich ? DICHOPTIC_GRID : ORDINARY_GRID;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(ox + x * cell + 0.5, oy);
    ctx.lineTo(ox + x * cell + 0.5, oy + cell * VISIBLE_ROWS);
  }
  for (let y = 1; y < VISIBLE_ROWS; y++) {
    ctx.moveTo(ox, oy + y * cell + 0.5);
    ctx.lineTo(ox + cell * COLS, oy + y * cell + 0.5);
  }
  ctx.stroke();

  const px = (x: number) => ox + x * cell;
  const py = (y: number) => oy + (y - HIDDEN_ROWS) * cell;

  // Settled stack: the stronger eye's layer in dichoptic mode.
  const stackColor = channelColor(ch.fellow, view.fellowContrast);
  for (let y = HIDDEN_ROWS; y < HIDDEN_ROWS + VISIBLE_ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const id = s.board[y * COLS + x];
      if (!id) continue;
      drawCell(ctx, px(x), py(y), cell, dich ? stackColor : ORDINARY_COLORS[ID_PIECE[id]], !dich);
    }
  }

  // Ghost and falling piece: the weaker eye's layer, always at full contrast.
  if (s.active && s.status !== "over") {
    const weak = channelColor(ch.weak, 1);
    if (s.ghostY !== null && s.ghostY !== s.active.y) {
      ctx.strokeStyle = dich ? channelColor(ch.weak, 0.55) : "rgba(27,34,48,0.28)";
      ctx.lineWidth = Math.max(1.5, cell * 0.07);
      for (const [x, y] of cellsOf({ ...s.active, y: s.ghostY })) {
        if (y < HIDDEN_ROWS) continue;
        const i = Math.max(2, cell * 0.12);
        ctx.strokeRect(px(x) + i, py(y) + i, cell - i * 2, cell - i * 2);
      }
    }
    for (const [x, y] of cellsOf(s.active)) {
      if (y < HIDDEN_ROWS) continue;
      drawCell(ctx, px(x), py(y), cell, dich ? weak : ORDINARY_COLORS[s.active.type], !dich);
    }
  }

  // Frame, visible to both eyes.
  ctx.strokeStyle = dich ? DICHOPTIC_FRAME : "#C9CED8";
  ctx.lineWidth = 2;
  ctx.strokeRect(ox - 1, oy - 1, cell * COLS + 2, cell * VISIBLE_ROWS + 2);
}

/** Draw the upcoming pieces stacked vertically (or in a row when the box is wide). */
export function drawPreview(canvas: HTMLCanvasElement, queue: PieceType[], view: ViewOptions, count = 2): void {
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { w, h, ctx } = fit;
  const dich = view.mode === "dichoptic";
  const ch = eyeChannels(view.weakEye, view.redEye);
  ctx.fillStyle = dich ? DICHOPTIC_BG : ORDINARY_BG;
  ctx.fillRect(0, 0, w, h);
  const horizontal = w > h;
  const slotW = horizontal ? w / count : w;
  const slotH = horizontal ? h : h / count;
  const cell = Math.floor(Math.min(slotW / 4.6, slotH / 3));
  queue.slice(0, count).forEach((type, i) => {
    const cells = SHAPES[type][0];
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const pw = (Math.max(...xs) - Math.min(...xs) + 1) * cell;
    const ph = (Math.max(...ys) - Math.min(...ys) + 1) * cell;
    const sx = (horizontal ? i * slotW : 0) + (slotW - pw) / 2 - Math.min(...xs) * cell;
    const sy = (horizontal ? 0 : i * slotH) + (slotH - ph) / 2 - Math.min(...ys) * cell;
    for (const [x, y] of cells) {
      drawCell(ctx, Math.round(sx + x * cell), Math.round(sy + y * cell), cell, dich ? channelColor(ch.weak, 1) : ORDINARY_COLORS[type], !dich);
    }
  });
}
