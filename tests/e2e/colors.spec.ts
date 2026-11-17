import { expect, test, type Page } from "@playwright/test";
import { COLS } from "../../src/game/engine";
import { DEFAULT_PALETTE, PALETTE_KEY } from "../../src/game/palette";
import { expectNoOverflow, watchConsole } from "./helpers";

const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 3);

/** Centre pixel of every visible cell. */
async function cellPixels(page: Page): Promise<number[][]> {
  return page.getByTestId("board").evaluate((el, cols) => {
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext("2d")!;
    const size = c.width / cols;
    const out: number[][] = [];
    for (let y = 0; y < Math.round(c.height / size); y++)
      for (let x = 0; x < cols; x++) {
        const d = ctx.getImageData(Math.floor((x + 0.5) * size), Math.floor((y + 0.5) * size), 1, 1).data;
        out.push([d[0], d[1], d[2]]);
      }
    return out;
  }, COLS);
}

async function openColors(page: import("@playwright/test").Page) {
  if (!(await page.getByTestId("colors").isVisible())) await page.getByTestId("open-colors").click();
}

test.describe("colours", () => {
  test("every colour is adjustable, used by the board, saved locally and resettable", async ({ page, isMobile }) => {
    const errors = watchConsole(page);
    await page.goto("/play/");
    await openColors(page);
    const panel = page.getByTestId("colors");
    await expect(panel).toBeVisible();
    for (const k of ["red", "cyan", "background", "board", "piece", "stack"]) await expect(page.getByTestId(`color-${k}`)).toBeVisible();
    await expect(page.getByTestId("colors-reset")).toBeDisabled();
    await expectNoOverflow(page);

    await page.getByTestId("color-red").fill("#ff2020");
    await page.getByTestId("color-cyan").fill("#20ffff");
    await page.getByTestId("color-background").fill("#303030");
    await page.getByTestId("color-board").fill("#404040");
    await page.getByTestId("color-piece").fill("#00ff00");
    await expect(page.getByTestId("colors-reset")).toBeEnabled();
    await expect(page.getByTestId("glasses-check")).toHaveCSS("background-color", "rgb(64, 64, 64)");

    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), PALETTE_KEY);
    expect(stored).toEqual({ red: "#ff2020", cyan: "#20ffff", background: "#303030", board: "#404040", piece: "#00ff00", stack: null });

    // Persists across a reload.
    await page.reload();
    await openColors(page);
    await expect(page.getByTestId("color-board")).toHaveValue("#404040");
    await expect(page.getByTestId("color-piece")).toHaveValue("#00ff00");

    // The game draws with them.
    await page.getByTestId("colors-done").click();
    await page.getByLabel("Speed", { exact: true }).fill("1");
    await page.getByTestId("start").click();
    await expect(page.getByTestId("game")).toHaveCSS("background-color", "rgb(48, 48, 48)");
    await expect
      .poll(async () => (await cellPixels(page)).filter((p) => near(p, [0, 255, 0])).length, { timeout: 10_000 })
      .toBe(4);
    const px = await cellPixels(page);
    expect(px.filter((p) => near(p, [64, 64, 64])).length).toBeGreaterThan(px.length - 10);

    // The piece still moves.
    const leftCol = async () => {
      const p = await cellPixels(page);
      return Math.min(...p.flatMap((c, i) => (near(c, [0, 255, 0]) ? [i % COLS] : [])));
    };
    const before = await leftCol();
    if (isMobile) await page.getByRole("button", { name: "Move left" }).tap();
    else await page.keyboard.press("ArrowLeft");
    await expect.poll(leftCol).toBe(before - 1);
    await expectNoOverflow(page);
    await page.getByRole("button", { name: "Quit", exact: true }).click();

    // Reset restores the defaults.
    await openColors(page);
    await page.getByTestId("colors-reset").click();
    await expect(page.getByTestId("color-board")).toHaveValue(DEFAULT_PALETTE.board);
    await expect(page.getByTestId("color-red")).toHaveValue(DEFAULT_PALETTE.red);
    await expect(page.getByTestId("colors-reset")).toBeDisabled();
    expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), PALETTE_KEY)).toEqual(DEFAULT_PALETTE);
    expect(errors).toEqual([]);
  });
});
