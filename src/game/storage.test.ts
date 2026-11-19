import { describe, expect, it } from "vitest";
import { BOUNDS, DEFAULT_PROFILE, adapt, type Profile } from "./adaptation";
import { STORAGE_KEY, loadProfile, sanitizeProfile, saveProfile, type KeyValueStore } from "./storage";

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe("storage", () => {
  it("returns defaults when nothing is stored", () => {
    expect(loadProfile(memoryStore())).toEqual(DEFAULT_PROFILE);
  });

  it("round-trips a profile across sessions", () => {
    const store = memoryStore();
    const p: Profile = { ...DEFAULT_PROFILE, history: [] };
    const { next } = adapt(p, {
      speed: p.speed, complexity: p.complexity, fellowContrast: p.fellowContrast,
      score: 4200, lines: 20, elapsedMs: 180_000, toppedOut: true,
    });
    expect(saveProfile(next, store)).toBe(true);
    const loaded = loadProfile(store);
    expect(loaded).toEqual(next);
    expect(loaded.speed).toBe(p.speed + 1);
  });

  it("falls back to defaults on corrupted JSON", () => {
    expect(loadProfile(memoryStore({ [STORAGE_KEY]: "{not json" }))).toEqual(DEFAULT_PROFILE);
  });

  it("clamps out-of-range and wrong-typed values", () => {
    const p = sanitizeProfile({ speed: 999, complexity: -4, fellowContrast: 7, weakEye: 3, history: "x" });
    expect(p.speed).toBe(BOUNDS.speed.max);
    expect(p.complexity).toBe(BOUNDS.complexity.min);
    expect(p.fellowContrast).toBe(BOUNDS.fellowContrast.max);
    expect(p.weakEye).toBe("left");
    expect(p.history).toEqual([]);
  });

  it("keeps the speed-up settings, clamped, with defaults for older saves", () => {
    const old = sanitizeProfile({ speed: 4 });
    expect(old.speedUpEveryMs).toBe(60_000);
    expect(old.speedUpStep).toBe(1);
    const p = sanitizeProfile({ speedUpEveryMs: 120_000, speedUpStep: 3 });
    expect([p.speedUpEveryMs, p.speedUpStep]).toEqual([120_000, 3]);
    const bad = sanitizeProfile({ speedUpEveryMs: 10, speedUpStep: 9 });
    expect([bad.speedUpEveryMs, bad.speedUpStep]).toEqual([30_000, 3]);
    expect(sanitizeProfile({ speedUpEveryMs: 1e9, speedUpStep: -2 })).toMatchObject({ speedUpEveryMs: 300_000, speedUpStep: 1 });
    expect(sanitizeProfile({ speedUpEveryMs: "x", speedUpStep: 1.6 })).toMatchObject({ speedUpEveryMs: 60_000, speedUpStep: 2 });
  });

  it("drops the old display-mode field from earlier saves", () => {
    const p = sanitizeProfile({ ...DEFAULT_PROFILE, mode: "ordinary", history: [{ at: "2026-11-08T00:00:00.000Z", mode: "ordinary", verdict: "good" }] });
    expect(p).not.toHaveProperty("mode");
    expect(p.history[0]).not.toHaveProperty("mode");
  });

  it("drops invalid history records", () => {
    const p = sanitizeProfile({
      history: [
        { at: "2026-11-08T00:00:00.000Z", verdict: "good", speed: 3, complexity: 2, fellowContrast: 0.5, score: 1, lines: 1, elapsedMs: 1, toppedOut: false, performance: 0.9 },
        { at: 5, verdict: "good" },
        null,
        { at: "x", verdict: "amazing" },
      ],
    });
    expect(p.history).toHaveLength(1);
  });

  it("survives a store that throws", () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(loadProfile(broken)).toEqual(DEFAULT_PROFILE);
    expect(saveProfile(DEFAULT_PROFILE, broken)).toBe(false);
    expect(saveProfile(DEFAULT_PROFILE, null)).toBe(false);
  });
});
