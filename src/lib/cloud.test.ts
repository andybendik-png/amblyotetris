import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, adapt } from "../game/adaptation";
import { DOC_MODE, PROFILE_FIELDS, docToPlayer, profileToDoc } from "./cloud";

describe("cloud document mapping", () => {
  it("writes exactly the profile fields, never trial or entitlement fields", () => {
    const d = profileToDoc({ ...DEFAULT_PROFILE, history: [] });
    expect(Object.keys(d).sort()).toEqual([...PROFILE_FIELDS, "mode"].sort());
    expect(d.mode).toBe(DOC_MODE);
    expect(d).not.toHaveProperty("trialStartedAt");
    expect(d).not.toHaveProperty("entitled");
  });

  it("round-trips a profile with history through a Firestore-like timestamp", () => {
    const p = adapt({ ...DEFAULT_PROFILE, history: [] }, {
      speed: 3, complexity: 2, fellowContrast: 0.5,
      score: 1234, lines: 9, elapsedMs: 180000, roundMs: 180000, toppedOut: false,
    }).next;
    const started = Date.UTC(2026, 10, 2);
    const back = docToPlayer({ ...profileToDoc(p), trialStartedAt: { toMillis: () => started } });
    expect(back?.profile).toEqual(p);
    expect(back?.trialStartedAtMs).toBe(started);
    expect(back?.entitled).toBe(false);
  });

  it("rejects documents without a trial start and clamps tampered values", () => {
    expect(docToPlayer(undefined)).toBeNull();
    expect(docToPlayer({ speed: 3 })).toBeNull();
    const p = docToPlayer({ speed: 999, fellowContrast: -1, trialStartedAt: 5, entitled: true });
    expect(p?.profile.speed).toBe(12);
    expect(p?.profile.fellowContrast).toBe(0.1);
    expect(p?.entitled).toBe(true);
  });
});
