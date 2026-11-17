import { expect, test } from "@playwright/test";
import { expectNoOverflow, expectNoPlaceholders, topOut, watchConsole } from "./helpers";

test.describe("landing", () => {
  test("loads with one clear CTA path, no overflow, placeholders or console errors", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("One game. Two eyes. Both needed.");
    const heroCta = page.locator(".hero").getByRole("link", { name: "Play free now" });
    await expect(heroCta).toBeVisible();
    const box = await heroCta.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height); // above the fold
    await expect(page.getByRole("link", { name: "Start 7-day free trial" })).toHaveAttribute("href", "/play/?signin=1");
    for (const t of ["Level 1 to 12", "10% to 100%, in 5% steps", "Gentle to Expert"]) await expect(page.getByText(t)).toBeVisible();
    await expectNoOverflow(page);
    await expectNoPlaceholders(page);
    await heroCta.click();
    await expect(page).toHaveURL(/\/play\/$/);
    await expect(page.getByTestId("setup")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("unknown routes show the 404 page", async ({ page }) => {
    const res = await page.goto("/nope/");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("This page does not exist.")).toBeVisible();
  });
});

test.describe("guest play", () => {
  test("plays a game without signing in and keeps the result on this device", async ({ page, isMobile }) => {
    const errors = watchConsole(page);
    await page.goto("/play/");
    await expect(page.getByTestId("setup")).toBeVisible();
    await expect(page.getByText("Free play: choose your own speed")).toBeVisible();
    await expect(page.getByTestId("google-signin")).toBeEnabled();
    await expectNoOverflow(page);
    await expectNoPlaceholders(page);

    // Glasses only: no display toggle; the per-eye check follows the lens setting; manual sliders for guests.
    await expect(page.getByRole("button", { name: /Without glasses/ })).toHaveCount(0);
    await expect(page.getByTestId("glasses-check")).toContainText("left eye open, the cyan square stays dark");
    await page.getByRole("button", { name: "Right eye" }).click();
    await expect(page.getByTestId("glasses-check")).toContainText("left eye open, the red square stays dark");
    await page.getByLabel("Speed", { exact: true }).fill("5");
    // Speed-up settings: defaults 1 min / +1 level, saved with the profile.
    await expect(page.getByRole("button", { name: "1 min", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "2 min", exact: true }).click();
    await page.getByRole("button", { name: "+2 levels" }).click();
    await expect(page.getByTestId("speed-value")).toHaveText("Level 5");
    await expectNoOverflow(page);

    await page.getByTestId("start").click();
    await expect(page.getByTestId("game")).toBeVisible();
    await expect(page.getByTestId("time")).toHaveText(/^0:0\d$/);
    await expect(page.getByTestId("level")).toHaveText("Level 5");
    const board = await page.getByTestId("board").boundingBox();
    expect(board!.width).toBeGreaterThan(150);
    expect(board!.height).toBeCloseTo(board!.width * 2, -1);
    await expectNoOverflow(page);

    // Pause stops the clock; resume continues.
    await expect(page.getByTestId("time")).not.toHaveText("0:00");
    await page.getByTestId("pause").click();
    await expect(page.getByTestId("pause")).toHaveText("Resume");
    const paused = await page.getByTestId("time").textContent();
    await page.waitForTimeout(1300);
    await expect(page.getByTestId("time")).toHaveText(paused!);
    await page.getByTestId("pause").click();

    // Dropping a piece scores nothing; only cleared rows do.
    if (isMobile) await page.getByRole("button", { name: "Hard drop" }).tap();
    else await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    await expect(page.getByTestId("score")).toHaveText("0");

    await topOut(page, isMobile);
    await expect(page.getByTestId("verdict")).toHaveText("Tough game");
    await expect(page.getByText("The stack reached the top.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in for 7 days of adaptive training/ })).toBeVisible();
    await expectNoOverflow(page);
    await expectNoPlaceholders(page);

    // Guest settings are not adapted, and persist locally across a reload.
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("amblyotetris.profile.v1")!));
    expect(stored).toMatchObject({ speed: 5, redEye: "right", gamesPlayed: 1, speedUpEveryMs: 120000, speedUpStep: 2 });
    expect(stored).not.toHaveProperty("mode");
    await page.reload();
    await expect(page.getByTestId("speed-value")).toHaveText("Level 5");
    await expect(page.getByRole("button", { name: "2 min", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(errors).toEqual([]);
  });

  test("keyboard controls move the piece (desktop)", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard is desktop only");
    await page.goto("/play/");
    await page.getByTestId("start").click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("score")).toHaveText("0"); // moving down scores nothing
    await page.keyboard.press("KeyP");
    await expect(page.getByTestId("pause")).toHaveText("Resume");
    await page.keyboard.press("KeyP");
    await expect(page.getByTestId("pause")).toHaveText("Pause");
    await page.getByRole("button", { name: "Quit", exact: true }).click();
    await expect(page.getByTestId("setup")).toBeVisible();
  });
});
