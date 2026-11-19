import { expect, test, type Page } from "@playwright/test";
import {
  backdateTrial,
  clearEmulators,
  expectNoOverflow,
  expectNoPlaceholders,
  latestOobLink,
  listPlayers,
  topOut,
  watchConsole,
} from "./helpers";

// Real Firebase Auth + Firestore *emulators* (project demo-amblyotetris), not production.

async function signInWithEmailLink(page: Page, email: string) {
  await page.goto("/play/?signin=1");
  await page.getByLabel("Email").fill(email);
  await page.getByTestId("email-submit").click();
  await expect(page.getByTestId("link-sent")).toContainText(email);
  const link = new URL(await latestOobLink(email));
  // The emulator's link carries the one-time code; open it on our /play/ page like the email would.
  await page.goto(`/play/${link.search}`);
  await expect(page.getByTestId("account-email")).toHaveText(`Signed in as ${email}`);
  await expect(page.getByTestId("trial-badge")).toBeVisible(); // player document created
}

test.beforeEach(async () => {
  await clearEmulators();
});

test("email link sign-in starts the 7-day trial and progress adapts and syncs", async ({ page, isMobile }) => {
  const errors = watchConsole(page);
  const email = `player-${isMobile ? "m" : "d"}@example.com`;
  await signInWithEmailLink(page, email);
  await expect(page).toHaveURL(/\/play\/$/); // one-time code removed from the address bar
  await expect(page.getByTestId("trial-badge")).toHaveText("7 days left in your free trial");
  await expect(page.getByTestId("adaptive-settings")).toBeVisible();
  await expectNoOverflow(page);
  await expectNoPlaceholders(page);

  const [doc] = await listPlayers();
  expect(doc.fields.speed.integerValue).toBe("3");
  expect(doc.fields.trialStartedAt.timestampValue).toBeTruthy();

  await page.getByTestId("start").click();
  await topOut(page, isMobile);
  await expect(page.getByTestId("verdict")).toHaveText("Tough game");
  const changes = page.getByTestId("changes");
  await expect(changes).toContainText("Level 3 → Level 2");
  await expect(changes).toContainText("Relaxed → Gentle");
  await expect(changes).toContainText("50% → 45%");
  await expect(page.getByTestId("save-note")).toHaveText("Saved to your account.");
  await expectNoOverflow(page);

  const [saved] = await listPlayers();
  expect(saved.fields.speed.integerValue).toBe("2");
  expect(saved.fields.complexity.integerValue).toBe("1");
  expect(saved.fields.fellowContrast.doubleValue).toBe(0.45);
  expect(saved.fields.gamesPlayed.integerValue).toBe("1");
  expect([saved.fields.speedUpEveryMs.integerValue, saved.fields.speedUpStep.integerValue]).toEqual(["60000", "1"]);
  expect(saved.fields.trialStartedAt.timestampValue).toBe(doc.fields.trialStartedAt.timestampValue);

  // A fresh session (cleared local storage, same account) gets the adapted settings from the cloud.
  await page.evaluate(() => localStorage.removeItem("amblyotetris.profile.v1"));
  await page.reload();
  await expect(page.getByTestId("cloud-speed")).toHaveText("2");
  await expect(page.getByTestId("games-played")).toHaveText("1");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByTestId("google-signin")).toBeVisible();
  expect(errors).toEqual([]);
});

test("after 7 days the paywall shows, free play continues, and nothing more is saved to the cloud", async ({ page, isMobile }) => {
  const errors = watchConsole(page);
  const email = `trial-${isMobile ? "m" : "d"}@example.com`;
  await signInWithEmailLink(page, email);
  const [doc] = await listPlayers();
  await backdateTrial(doc.id, 7.01);
  await page.reload();

  await expect(page.getByTestId("paywall")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Keep your training adapting" })).toBeVisible();
  await expect(page.getByTestId("subscribe")).toBeDisabled();
  await expect(page.getByText("Plans are not on sale yet. Nothing has been charged.")).toBeVisible();
  await expectNoOverflow(page);
  await expectNoPlaceholders(page);

  await page.getByTestId("free-play").click();
  await expect(page.getByTestId("trial-badge")).toHaveText("Your free trial has ended");
  await expect(page.getByText("Free play: choose your own speed")).toBeVisible();
  await page.getByTestId("start").click();
  await topOut(page, isMobile);
  await expect(page.getByTestId("changes")).toHaveCount(0);
  const [after] = await listPlayers();
  expect(after.fields.gamesPlayed.integerValue).toBe("0");
  await page.getByRole("button", { name: "Change settings" }).click();
  await page.getByRole("button", { name: "See plan options" }).click();
  await expect(page.getByTestId("paywall")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Google sign-in through the Auth emulator popup", async ({ page, isMobile }) => {
  const errors = watchConsole(page);
  await page.goto("/play/");
  const popupPromise = page.waitForEvent("popup");
  await page.getByTestId("google-signin").click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  await popup.getByText("Add new account").click();
  const email = `google-${isMobile ? "m" : "d"}@example.com`;
  await popup.getByLabel("Email").fill(email);
  await popup.getByRole("button", { name: /Sign in with Google/i }).click();
  await expect(page.getByTestId("account-email")).toHaveText(`Signed in as ${email}`);
  await expect(page.getByTestId("trial-badge")).toHaveText("7 days left in your free trial");
  expect((await listPlayers()).length).toBe(1);
  expect(errors).toEqual([]);
});

test("an email link opened without the remembered address asks to confirm it", async ({ page, isMobile }) => {
  const errors = watchConsole(page);
  const email = `other-device-${isMobile ? "m" : "d"}@example.com`;
  await page.goto("/play/");
  await page.getByLabel("Email").fill(email);
  await page.getByTestId("email-submit").click();
  await expect(page.getByTestId("link-sent")).toBeVisible();
  await page.evaluate(() => localStorage.clear()); // like opening the link on another device
  const link = new URL(await latestOobLink(email));
  await page.goto(`/play/${link.search}`);
  await expect(page.getByRole("heading", { name: "Finish signing in" })).toBeVisible();
  await page.getByLabel("Confirm the email address the link was sent to").fill(email);
  await page.getByTestId("email-submit").click();
  await expect(page.getByTestId("account-email")).toHaveText(`Signed in as ${email}`);
  await expect(page.getByTestId("trial-badge")).toHaveText("7 days left in your free trial");
  await expectNoOverflow(page);
  expect(errors).toEqual([]);
});

async function openColors(page: import("@playwright/test").Page) {
  if (!(await page.getByTestId("colors").isVisible())) await page.getByTestId("open-colors").click();
}

test("colours sync to the account: local colours upload on sign-in and come back from the cloud", async ({ page, isMobile }) => {
  const errors = watchConsole(page);
  // Guest colours on this device before signing in.
  await page.goto("/play/");
  await openColors(page);
  await page.getByTestId("color-board").fill("#404040");
  const email = `colors-${isMobile ? "m" : "d"}@example.com`;
  await signInWithEmailLink(page, email);
  await openColors(page);
  await expect(page.getByTestId("color-board")).toHaveValue("#404040");
  await expect.poll(async () => (await listPlayers())[0]?.fields.colors?.mapValue?.fields.board?.stringValue).toBe("#404040");

  // A change while signed in is written to the document.
  await page.getByTestId("color-piece").fill("#00ff00");
  await expect.poll(async () => (await listPlayers())[0]?.fields.colors?.mapValue?.fields.piece?.stringValue).toBe("#00ff00");
  const [doc] = await listPlayers();
  expect(doc.fields.colors.mapValue!.fields.stack).toEqual({ nullValue: null });

  // A fresh device (no local colours) gets them back from the cloud.
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("amblyotetris.colors")) localStorage.removeItem(k);
  });
  await page.reload();
  await openColors(page);
  await expect(page.getByTestId("color-board")).toHaveValue("#404040");
  await expect(page.getByTestId("color-piece")).toHaveValue("#00ff00");
  await expectNoOverflow(page);
  expect(errors).toEqual([]);
});
