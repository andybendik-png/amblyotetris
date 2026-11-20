import { expect, test, type Page } from "@playwright/test";
import { expectNoOverflow, expectNoPlaceholders, watchConsole } from "./helpers";

/** Answer every trial of the running test; `pick` maps the shown stimulus to an answer test id. */
async function answerAll(page: Page, pick: (stim: Record<string, number>) => string) {
  for (let i = 0; i < 80; i++) {
    const runner = page.getByTestId("test-runner");
    if (!(await runner.isVisible())) return;
    const raw = await page.getByTestId("stimulus").getAttribute("data-stim");
    const btn = raw ? page.getByTestId(pick(JSON.parse(raw))) : null;
    if (!raw || !btn || !(await btn.isEnabled().catch(() => false))) {
      await page.waitForTimeout(80);
      continue;
    }
    await btn.click();
    await page.waitForTimeout(300);
  }
}

async function calibrate(page: Page) {
  await expect(page.getByTestId("device-calibration")).toBeVisible();
  await page.getByTestId("cal-diagonal").fill("14");
  await expect(page.getByTestId("cal-summary")).toContainText("pixels");
  await page.getByTestId("cal-save").click();
}

test("eye tests: calibrate, acuity for one eye, glasses tests and eye balance into the game", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchConsole(page);
  await page.goto("/tests/");
  await expect(page.getByTestId("tests-home")).toBeVisible();
  await expect(page.getByTestId("device-status")).toContainText("Not set");
  await expectNoOverflow(page);
  await expectNoPlaceholders(page);

  // Acuity, right eye only, answering correctly: the result must be a logMAR value.
  await page.getByTestId("start-acuity").click();
  await calibrate(page);
  await expect(page.getByTestId("test-intro")).toBeVisible();
  await page.getByTestId("eyes-right").click();
  await page.getByTestId("intro-start").click();
  await expect(page.getByTestId("cover-eye")).toContainText("left");
  await page.getByTestId("cover-start").click();
  await expect(page.getByTestId("test-runner")).toBeVisible();
  await expectNoOverflow(page);
  await answerAll(page, (s) => `answer-${s.orientation}`);
  await expect(page.getByTestId("test-done")).toBeVisible();
  await expect(page.getByTestId("result-right").getByTestId("result-value")).toContainText("logMAR");
  await expectNoPlaceholders(page);

  // Note is kept with the local result.
  await page.getByTestId("result-note").fill("morning, new glasses");
  await page.getByTestId("done-home").click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("amblyotetris.eyeTests.v1") ?? "[]")[0]?.note ?? null)).toBe("morning, new glasses");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("amblyotetris.eyeTests.v1") ?? "[]"));
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ test: "acuity", eye: "right", unit: "logMAR", methodVersion: 1, note: "morning, new glasses" });
  expect(stored[0].trialCount).toBe(24);

  // Four-dot test needs the glasses check first.
  await page.getByTestId("start-worth4").click();
  await expect(page.getByTestId("glasses-calibration")).toBeVisible();
  await page.getByTestId("red-eye-right").click();
  await page.getByTestId("glasses-save").click();
  await page.getByTestId("intro-start").click();
  await answerAll(page, () => "answer-4");
  await expect(page.getByTestId("result-both").getByTestId("result-value")).toContainText("Both eyes together");
  await page.getByTestId("done-home").click();
  await expect(page.getByTestId("glasses-status")).toContainText("right eye");

  // Eye balance: always report the weaker (left) eye's C, then use the result in the game.
  await page.getByTestId("start-balance").click();
  await page.getByRole("group", { name: "Weaker eye" }).getByRole("button", { name: "Left eye" }).click();
  await page.getByTestId("intro-start").click();
  await answerAll(page, (s) => `answer-${s.weakOrientation}`);
  await expect(page.getByTestId("result-both")).toBeVisible();
  await page.getByTestId("use-balance").click();
  await expect(page.getByTestId("use-balance")).toContainText("Game eye balance set to");
  const pending = await page.evaluate(() => JSON.parse(localStorage.getItem("amblyotetris.pendingSettings.v1") ?? "{}"));
  expect(pending).toMatchObject({ weakEye: "left", redEye: "right" });
  expect(pending.fellowContrast).toBeGreaterThanOrEqual(0.9);

  // The game picks the settings up.
  await page.goto("/play/");
  await expect(page.getByTestId("setup")).toBeVisible();
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem("amblyotetris.profile.v1") ?? "{}"));
  expect(profile).toMatchObject({ weakEye: "left", redEye: "right", fellowContrast: pending.fellowContrast });

  expect(errors.filter((e) => !/firestore|ERR_CONNECTION|Failed to load resource/i.test(e))).toEqual([]);
});
