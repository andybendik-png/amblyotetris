import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, adapt } from "../game/adaptation";
import { DEFAULT_PALETTE } from "../game/palette";
import { DOC_MODE, PROFILE_FIELDS, docToPlayer, paletteToDoc, profileToDoc } from "./cloud";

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
      score: 1234, lines: 9, elapsedMs: 180000, toppedOut: true,
    }).next;
    const started = Date.UTC(2026, 10, 2);
    const back = docToPlayer({ ...profileToDoc(p), trialStartedAt: { toMillis: () => started } });
    expect(back?.profile).toEqual(p);
    expect(back?.trialStartedAtMs).toBe(started);
    expect(back?.entitled).toBe(false);
  });

  it("maps the speed-up settings, defaulting them for documents saved before they existed", () => {
    const d = profileToDoc({ ...DEFAULT_PROFILE, speedUpEveryMs: 30_000, speedUpStep: 2, history: [] });
    expect([d.speedUpEveryMs, d.speedUpStep]).toEqual([30_000, 2]);
    expect(Number.isInteger(d.speedUpEveryMs) && Number.isInteger(d.speedUpStep)).toBe(true);
    expect(docToPlayer({ ...d, trialStartedAt: 5 })?.profile).toMatchObject({ speedUpEveryMs: 30_000, speedUpStep: 2 });
    const { speedUpEveryMs: _a, speedUpStep: _b, ...old } = d;
    expect(docToPlayer({ ...old, trialStartedAt: 5 })?.profile).toMatchObject({ speedUpEveryMs: 60_000, speedUpStep: 1 });
    expect(docToPlayer({ ...d, speedUpEveryMs: 7, speedUpStep: 50, trialStartedAt: 5 })?.profile).toMatchObject({ speedUpEveryMs: 30_000, speedUpStep: 3 });
  });

  it("rejects documents without a trial start and clamps tampered values", () => {
    expect(docToPlayer(undefined)).toBeNull();
    expect(docToPlayer({ speed: 3 })).toBeNull();
    const p = docToPlayer({ speed: 999, fellowContrast: -1, trialStartedAt: 5, entitled: true });
    expect(p?.profile.speed).toBe(12);
    expect(p?.profile.fellowContrast).toBe(0.1);
    expect(p?.entitled).toBe(true);
  });

  it("maps the optional colors map, sanitizing bad values and keeping null overrides", () => {
    expect(docToPlayer({ trialStartedAt: 5 })?.colors).toBeNull();
    const c = docToPlayer({ trialStartedAt: 5, colors: { red: "#FF0000", cyan: "nope", piece: null, stack: "#00ff00" } })?.colors;
    expect(c).toEqual({ ...DEFAULT_PALETTE, red: "#ff0000", stack: "#00ff00" });
    const d = paletteToDoc({ ...DEFAULT_PALETTE, board: "#123456" });
    expect(Object.keys(d).sort()).toEqual(["background", "board", "cyan", "piece", "red", "stack"]);
    for (const v of Object.values(d)) expect(v === null || (typeof v === "string" && v.length <= 16)).toBe(true);
  });
});
