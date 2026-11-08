import { expect, type Page } from "@playwright/test";

export const PROJECT = "demo-amblyotetris";
export const AUTH_EMU = "http://127.0.0.1:9199";
export const FS_EMU = "http://127.0.0.1:8180";

/** Collect console errors and uncaught exceptions for the whole test. */
export function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

export async function expectNoOverflow(page: Page) {
  const o = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    wide: [...document.querySelectorAll("body *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
      })
      .map((el) => `${el.tagName}.${(el as HTMLElement).className}`)
      .slice(0, 5),
  }));
  expect(o.sw, `horizontal overflow from: ${o.wide.join(", ")}`).toBeLessThanOrEqual(o.cw);
  expect(o.wide).toEqual([]);
}

const PLACEHOLDER = /lorem|ipsum|\bTODO\b|\bTBD\b|\bFIXME\b|\[[^\]]*\.\.\.[^\]]*\]|\{\{|\}\}|\bplaceholder\b|xxx|undefined|NaN|\[object/i;

export async function expectNoPlaceholders(page: Page) {
  const text = await page.evaluate(() => document.body.innerText);
  expect(text.match(PLACEHOLDER)?.[0] ?? null).toBeNull();
}

/** Hard-drop pieces until the round ends (a quick top-out). */
export async function topOut(page: Page, mobile: boolean) {
  const drop = page.getByRole("button", { name: "Hard drop" });
  for (let i = 0; i < 80; i++) {
    if (await page.getByTestId("result").isVisible()) return;
    if (mobile) await drop.tap();
    else await page.keyboard.press("Space");
    await page.waitForTimeout(40);
  }
  await expect(page.getByTestId("result")).toBeVisible();
}

export async function clearEmulators() {
  await fetch(`${AUTH_EMU}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  await fetch(`${FS_EMU}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
}

export async function latestOobLink(email: string): Promise<string> {
  const res = await fetch(`${AUTH_EMU}/emulator/v1/projects/${PROJECT}/oobCodes`);
  const { oobCodes } = (await res.json()) as { oobCodes: { email: string; oobLink: string; requestType: string }[] };
  const mine = oobCodes.filter((c) => c.email === email && c.requestType === "EMAIL_SIGNIN");
  if (!mine.length) throw new Error(`no sign-in link for ${email}`);
  return mine[mine.length - 1].oobLink;
}

type FsValue = {
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  nullValue?: null;
  mapValue?: { fields: Record<string, FsValue> };
};

/** Read every player document straight from the emulator (admin, bypasses rules). */
export async function listPlayers(): Promise<{ id: string; fields: Record<string, FsValue> }[]> {
  const res = await fetch(`${FS_EMU}/v1/projects/${PROJECT}/databases/(default)/documents/amblyotetrisPlayers`, {
    headers: { Authorization: "Bearer owner" },
  });
  const json = (await res.json()) as { documents?: { name: string; fields: Record<string, FsValue> }[] };
  return (json.documents ?? []).map((d) => ({ id: d.name.split("/").pop()!, fields: d.fields }));
}

export async function backdateTrial(uid: string, days: number) {
  const ts = new Date(Date.now() - days * 86400000).toISOString();
  const url = `${FS_EMU}/v1/projects/${PROJECT}/databases/(default)/documents/amblyotetrisPlayers/${uid}?updateMask.fieldPaths=trialStartedAt`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "content-type": "application/json" },
    body: JSON.stringify({ fields: { trialStartedAt: { timestampValue: ts } } }),
  });
  if (!res.ok) throw new Error(`backdate failed ${res.status}`);
}
