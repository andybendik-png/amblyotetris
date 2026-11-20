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

test("history: per-eye charts, setup filter, normal-variation marks and table", async ({ page }) => {
  const errors = watchConsole(page);
  const base = { v: 1, methodVersion: 1, mode: "quick", cssPxPerMm: 6, dpr: 3, glasses: false, glassesCal: null, unit: "logMAR", floor: -0.2, runDiff: null, trialCount: 24, runs: [{ result: 0, trials: [] }], note: null, test: "acuity" };
  const seed = [
    { ...base, id: "a1", at: "2026-01-01T09:00:00Z", eye: "right", result: 0.4, deviceType: "phone", distanceMm: 400 },
    { ...base, id: "a2", at: "2026-01-01T09:05:00Z", eye: "left", result: 0.1, deviceType: "phone", distanceMm: 400 },
    { ...base, id: "a3", at: "2026-02-01T09:00:00Z", eye: "right", result: 0.35, deviceType: "phone", distanceMm: 400, note: "tired" },
    { ...base, id: "a4", at: "2026-02-01T09:05:00Z", eye: "left", result: 0.1, deviceType: "phone", distanceMm: 400 },
    { ...base, id: "a5", at: "2026-03-01T09:00:00Z", eye: "right", result: 0.2, deviceType: "phone", distanceMm: 400 },
    { ...base, id: "a6", at: "2026-03-01T09:00:00Z", eye: "right", result: 0.0, deviceType: "laptop", distanceMm: 600 },
    { ...base, id: "w1", at: "2026-03-01T10:00:00Z", eye: "both", test: "worth4", deviceType: "phone", distanceMm: 400, unit: "category", glasses: true, glassesCal: { red: "#ff0000", cyan: "#00ffff", redEye: "left" }, result: "fusion/suppress-left", floor: null, runs: [{ result: "fusion/suppress-left", trials: [] }] },
  ];
  await page.addInitScript((s) => {
    localStorage.setItem("amblyotetris.eyeTests.v1", JSON.stringify(s));
    localStorage.setItem("amblyotetris.device.v1", JSON.stringify({ v: 1, deviceType: "phone", cssPxPerMm: 6, dpr: 3, distanceMm: 400, method: "diagonal", diagonalInches: 6.1, calibratedAt: "2026-01-01T00:00:00Z" }));
  }, seed);
  await page.goto("/tests/history/");
  const acuity = page.getByTestId("history-acuity");
  await expect(acuity).toBeVisible();
  await expect(page.getByTestId("filter-device")).toHaveValue("phone");
  await expect(page.getByTestId("filter-distance")).toHaveValue("400");
  // 5 phone results: 3 right + 2 left points; the left eye's unchanged value and the right eye's -0.05 are rings.
  await expect(acuity.locator("svg[role=img] circle")).toHaveCount(5);
  await expect(acuity.locator('svg[role=img] circle[fill="var(--surface)"]')).toHaveCount(2);
  await expect(acuity.locator(".chart-legend")).toContainText("Right eye");
  await expect(acuity.locator(".chart-legend")).toContainText("Improving");
  await acuity.getByText("Show as table").click();
  await expect(acuity.locator("tbody tr")).toHaveCount(5);
  await expect(acuity.locator("tbody")).toContainText("normal variation");
  await expect(acuity.locator("tbody")).toContainText("tired");
  // Keyboard crosshair shows a tooltip.
  await acuity.locator("svg[role=img]").focus();
  await page.keyboard.press("ArrowRight");
  await expect(acuity.locator(".chart-tip")).toBeVisible();
  await expectNoOverflow(page);
  await expectNoPlaceholders(page);

  await page.getByTestId("filter-device").selectOption("all");
  await page.getByTestId("filter-distance").selectOption("all");
  await expect(acuity.locator("svg[role=img] circle")).toHaveCount(6);
  await expect(page.getByTestId("history-worth4")).toContainText("Distance (small pattern)");
  expect(errors.filter((e) => !/firestore|ERR_CONNECTION|Failed to load resource/i.test(e))).toEqual([]);
});
