/** 7-day, no-card trial of adaptive progression for signed-in players. */

export const TRIAL_DAYS = 7;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const TRIAL_MS = TRIAL_DAYS * DAY_MS;

export type TrialState = "active" | "expired" | "entitled";

export interface TrialStatus {
  state: TrialState;
  /** Whole days left, rounded up (7 on day one, 1 on the last day, 0 once over). */
  daysLeft: number;
  endsAt: number;
  /** Adaptive progression and cloud saves are on. */
  adaptive: boolean;
}

export function trialStatus(startedAtMs: number, nowMs: number, entitled = false): TrialStatus {
  const endsAt = startedAtMs + TRIAL_MS;
  const remaining = endsAt - nowMs;
  if (entitled) return { state: "entitled", daysLeft: 0, endsAt, adaptive: true };
  if (remaining <= 0) return { state: "expired", daysLeft: 0, endsAt, adaptive: false };
  return {
    state: "active",
    daysLeft: Math.min(TRIAL_DAYS, Math.ceil(remaining / DAY_MS)),
    endsAt,
    adaptive: true,
  };
}

export function trialLabel(s: TrialStatus): string {
  if (s.state === "entitled") return "Adaptive training is on";
  if (s.state === "expired") return "Your free trial has ended";
  return s.daysLeft === 1 ? "Last day of your free trial" : `${s.daysLeft} days left in your free trial`;
}
