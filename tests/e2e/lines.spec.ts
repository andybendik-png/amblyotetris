import { expect, test, type Page } from "@playwright/test";
import { COLS, VISIBLE_ROWS } from "../../src/game/engine";
import { PIECE_TYPES, SHAPES, type PieceType } from "../../src/game/pieces";
import { DEFAULT_PROFILE } from "../../src/game/adaptation";
import { FIELD_COLOR, pieceColor, stackColor } from "../../src/game/render";
import { expectNoOverflow, watchConsole } from "./helpers";

type Cell = [number, number];
const rgb = (c: string) => c.match(/\d+/g)!.map(Number);
const VIEW = DEFAULT_PROFILE;
const COLORS = { empty: rgb(FIELD_COLOR), piece: rgb(pieceColor(VIEW)), stack: rgb(stackColor(VIEW)) };
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 3);

/** Read the playfield from the canvas: the centre pixel of every cell. */
async function readBoard(page: Page): Promise<{ piece: Cell[]; stack: boolean[][]; unknown: number }> {
  const px = await page.getByTestId("board").evaluate((el, [cols, rows]) => {
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext("2d")!;
    const size = c.width / cols;
    const out: number[][] = [];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const d = ctx.getImageData(Math.floor((x + 0.5) * size), Math.floor((y + 0.5) * size), 1, 1).data;
        out.push([d[0], d[1], d[2]]);
      }
    return out;
  }, [COLS, VISIBLE_ROWS]);
  const piece: Cell[] = [];
  const stack = Array.from({ length: VISIBLE_ROWS }, () => Array<boolean>(COLS).fill(false));
  let unknown = 0;
  px.forEach((p, i) => {
    const x = i % COLS;
    const y = Math.floor(i / COLS);
    if (near(p, COLORS.piece)) piece.push([x, y]);
    else if (near(p, COLORS.stack)) stack[y][x] = true;
    else if (!near(p, COLORS.empty)) unknown++;
  });
  return { piece, stack, unknown };
}

const norm = (cells: readonly (readonly [number, number])[]) => {
  const mx = Math.min(...cells.map((c) => c[0]));
  const my = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y]) => `${x - mx},${y - my}`).sort().join(" ");
};

function identify(cells: Cell[]): PieceType {
  const key = norm(cells);
  const t = PIECE_TYPES.find((p) => norm(SHAPES[p][0]) === key);
  if (!t) throw new Error(`unknown piece ${key}`);
  return t;
}

/** Greedy placement: most lines, then fewest holes, lowest and flattest stack. */
function plan(type: PieceType, cells: Cell[], stack: boolean[][]): { rot: number; dx: number } {
  const s0 = SHAPES[type][0];
  const ox = Math.min(...cells.map((c) => c[0])) - Math.min(...s0.map((c) => c[0]));
  let best = { rot: 0, dx: 0, score: -Infinity };
  for (let rot = 0; rot < 4; rot++) {
    const shape = SHAPES[type][rot];
    for (let dx = -10; dx <= 10; dx++) {
      const xs = shape.map(([x]) => x + ox + dx);
      if (Math.min(...xs) < 0 || Math.max(...xs) >= COLS) continue;
      const fits = (y: number) =>
        shape.every(([x, sy]) => {
          const yy = sy + y;
          return yy < VISIBLE_ROWS && (yy < 0 || !stack[yy][x + ox + dx]);
        });
      let y = -4;
      if (!fits(y)) continue;
      while (fits(y + 1)) y++;
      const g = stack.map((r) => [...r]);
      for (const [x, sy] of shape) if (sy + y >= 0) g[sy + y][x + ox + dx] = true;
      const full = g.filter((r) => r.every(Boolean)).length;
      const rows = g.filter((r) => !r.every(Boolean));
      let holes = 0;
      let height = 0;
      let bump = 0;
      let prev = -1;
      for (let x = 0; x < COLS; x++) {
        const top = rows.findIndex((r) => r[x]);
        const h = top < 0 ? 0 : rows.length - top;
        if (top >= 0) for (let yy = top; yy < rows.length; yy++) if (!rows[yy][x]) holes++;
        height += h;
        if (prev >= 0) bump += Math.abs(h - prev);
        prev = h;
      }
      const score = full * 100 - holes * 8 - height - bump;
      if (score > best.score) best = { rot, dx, score };
    }
  }
  return best;
}

/** Wait until the whole falling piece is on screen (soft-dropping it out of the hidden rows). */
async function visiblePiece(page: Page) {
  for (let i = 0; i < 40; i++) {
    const b = await readBoard(page);
    if (b.piece.length === 4 && b.unknown === 0) return b;
    if (b.piece.length > 0 && b.piece.length < 4) await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(60);
  }
  throw new Error("no falling piece on screen");
}

test.describe("line clear", () => {
  test("the piece moves and a full row clears", async ({ page, isMobile }) => {
    const errors = watchConsole(page);
    await page.goto("/play/");
    await page.getByLabel("Speed", { exact: true }).fill("1");
    await page.getByTestId("start").click();
    await expect(page.getByTestId("game")).toBeVisible();
    await expectNoOverflow(page);

    // The falling piece moves one column per tap (touch) or key press (desktop).
    const first = await visiblePiece(page);
    if (isMobile) await page.getByRole("button", { name: "Move left" }).tap();
    else await page.keyboard.press("ArrowLeft");
    const leftCol = (cells: Cell[]) => Math.min(...cells.map((c) => c[0]));
    await expect.poll(async () => leftCol((await readBoard(page)).piece)).toBe(leftCol(first.piece) - 1);

    for (let n = 0; n < 60 && (await page.getByTestId("score").textContent()) === "0"; n++) {
      const b = await visiblePiece(page);
      const type = identify(b.piece);
      const { rot, dx } = plan(type, b.piece, b.stack);
      for (let r = 0; r < rot; r++) await page.keyboard.press("ArrowUp");
      for (let i = 0; i < Math.abs(dx); i++) await page.keyboard.press(dx < 0 ? "ArrowLeft" : "ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(200);
    }
    await expect(page.getByTestId("score")).not.toHaveText("0");
    // After the clear the board is redrawn with only field, stack and piece colours.
    await page.waitForTimeout(200);
    expect((await readBoard(page)).unknown).toBe(0);
    await expectNoOverflow(page);
    expect(errors).toEqual([]);
  });
});
