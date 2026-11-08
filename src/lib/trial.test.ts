import { describe, expect, it } from "vitest";
import { DAY_MS, TRIAL_DAYS, trialLabel, trialStatus } from "./trial";

const start = Date.UTC(2026, 10, 1, 12);

describe("trial", () => {
  it("is active with 7 days left right after sign-in", () => {
    const s = trialStatus(start, start + 1000);
    expect(s).toMatchObject({ state: "active", daysLeft: TRIAL_DAYS, adaptive: true });
    expect(trialLabel(s)).toBe("7 days left in your free trial");
  });

  it("counts down whole days and labels the last day", () => {
    expect(trialStatus(start, start + 2.5 * DAY_MS).daysLeft).toBe(5);
    const last = trialStatus(start, start + 6.5 * DAY_MS);
    expect(last.daysLeft).toBe(1);
    expect(trialLabel(last)).toBe("Last day of your free trial");
  });

  it("expires exactly 7 days after it started", () => {
    expect(trialStatus(start, start + 7 * DAY_MS - 1).state).toBe("active");
    const s = trialStatus(start, start + 7 * DAY_MS);
    expect(s).toMatchObject({ state: "expired", daysLeft: 0, adaptive: false });
    expect(trialLabel(s)).toBe("Your free trial has ended");
  });

  it("an entitled player stays adaptive after the trial", () => {
    expect(trialStatus(start, start + 30 * DAY_MS, true)).toMatchObject({ state: "entitled", adaptive: true });
  });
});
