import { describe, expect, it } from "vitest";
import { BOUNDS, DEFAULT_PROFILE, HISTORY_LIMIT, adapt, applyResult, evaluate, targetLinesPerMinute, type GameResult, type Profile } from "./adaptation";

const ROUND = 180_000;

function result(p: Profile, over: Partial<GameResult> = {}): GameResult {
  return {
    mode: p.mode,
    speed: p.speed,
    complexity: p.complexity,
    fellowContrast: p.fellowContrast,
    score: 1000,
    lines: 0,
    elapsedMs: ROUND,
    roundMs: ROUND,
    toppedOut: false,
    ...over,
  };
}

/** A full round at the target line rate. */
const goodGame = (p: Profile, over: Partial<GameResult> = {}) =>
  result(p, { lines: Math.ceil(targetLinesPerMinute(p.speed) * 3), ...over });
/** Topped out after 20 seconds with one line. */
const badGame = (p: Profile, over: Partial<GameResult> = {}) =>
  result(p, { lines: 1, elapsedMs: 20_000, toppedOut: true, ...over });

const profile = (over: Partial<Profile> = {}): Profile => ({ ...DEFAULT_PROFILE, history: [], ...over });

describe("evaluate", () => {
  it("rates a full round at target pace as good", () => {
    const e = evaluate(goodGame(profile()));
    expect(e.verdict).toBe("good");
    expect(e.performance).toBe(1);
  });

  it("rates an early top-out as tough", () => {
    expect(evaluate(badGame(profile())).verdict).toBe("tough");
  });

  it("never rates a topped-out game as good, even at a high line rate", () => {
    const p = profile();
    const e = evaluate(result(p, { lines: 30, elapsedMs: 0.9 * ROUND, toppedOut: true }));
    expect(e.verdict).toBe("steady");
  });

  it("rates a survived round at a slow pace as steady", () => {
    const p = profile();
    const e = evaluate(result(p, { lines: Math.round(targetLinesPerMinute(p.speed) * 3 * 0.4) }));
    expect(e.verdict).toBe("steady");
  });

  it("expects a quicker rhythm at higher speeds", () => {
    expect(targetLinesPerMinute(10)).toBeGreaterThan(targetLinesPerMinute(1));
  });
});

describe("adapt", () => {
  it("a good dichoptic game makes speed, piece mix and eye balance harder", () => {
    const p = profile({ mode: "dichoptic" });
    const { next, changes } = adapt(p, goodGame(p));
    expect(next.speed).toBe(p.speed + 1);
    expect(next.complexity).toBe(p.complexity + 1);
    expect(next.fellowContrast).toBeCloseTo(p.fellowContrast + 0.05);
    expect(changes.every((c) => c.to > c.from)).toBe(true);
  });

  it("a bad dichoptic game makes all three easier", () => {
    const p = profile({ mode: "dichoptic" });
    const { next } = adapt(p, badGame(p));
    expect(next.speed).toBe(p.speed - 1);
    expect(next.complexity).toBe(p.complexity - 1);
    expect(next.fellowContrast).toBeCloseTo(p.fellowContrast - 0.05);
  });

  it("a steady game holds everything", () => {
    const p = profile({ mode: "dichoptic" });
    const { next, changes } = adapt(p, result(p, { lines: 5 }));
    expect(next.speed).toBe(p.speed);
    expect(next.complexity).toBe(p.complexity);
    expect(next.fellowContrast).toBe(p.fellowContrast);
    expect(changes.every((c) => c.to === c.from && !c.atBound)).toBe(true);
  });

  it("ordinary games never change the eye balance", () => {
    const p = profile({ mode: "ordinary", fellowContrast: 0.4 });
    expect(adapt(p, goodGame(p)).next.fellowContrast).toBe(0.4);
    expect(adapt(p, badGame(p)).next.fellowContrast).toBe(0.4);
    expect(adapt(p, goodGame(p)).changes.map((c) => c.key)).not.toContain("fellowContrast");
  });

  it("stays within the upper bounds after many good games", () => {
    let p = profile({ mode: "dichoptic" });
    for (let i = 0; i < 50; i++) p = adapt(p, goodGame(p)).next;
    expect(p.speed).toBe(BOUNDS.speed.max);
    expect(p.complexity).toBe(BOUNDS.complexity.max);
    expect(p.fellowContrast).toBe(BOUNDS.fellowContrast.max);
    const last = adapt(p, goodGame(p));
    expect(last.changes.every((c) => c.atBound)).toBe(true);
  });

  it("stays within the lower bounds after many bad games", () => {
    let p = profile({ mode: "dichoptic" });
    for (let i = 0; i < 50; i++) p = adapt(p, badGame(p)).next;
    expect(p.speed).toBe(BOUNDS.speed.min);
    expect(p.complexity).toBe(BOUNDS.complexity.min);
    expect(p.fellowContrast).toBe(BOUNDS.fellowContrast.min);
  });

  it("records history (capped), best score and games played", () => {
    let p = profile();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) p = adapt(p, result(p, { score: i * 10, lines: 5 })).next;
    expect(p.history).toHaveLength(HISTORY_LIMIT);
    expect(p.gamesPlayed).toBe(HISTORY_LIMIT + 5);
    expect(p.bestScore).toBe((HISTORY_LIMIT + 4) * 10);
    expect(p.history.at(-1)!.verdict).toBe("steady");
  });

  it("does not mutate the input profile", () => {
    const p = profile({ mode: "dichoptic" });
    const copy = JSON.parse(JSON.stringify(p));
    adapt(p, goodGame(p));
    expect(p).toEqual(copy);
  });
});

describe("applyResult", () => {
  it("adaptive play moves the settings like adapt()", () => {
    const p = profile({ mode: "dichoptic" });
    const a = applyResult(p, goodGame(p), true);
    expect(a.next.speed).toBe(p.speed + 1);
    expect(a.changes.length).toBe(3);
  });

  it("non-adaptive play keeps the chosen settings but records the game", () => {
    const p = profile({ mode: "dichoptic", speed: 7, complexity: 4, fellowContrast: 0.35 });
    for (const r of [goodGame(p, { score: 5000 }), badGame(p)]) {
      const a = applyResult(p, r, false);
      expect(a.changes).toEqual([]);
      expect([a.next.speed, a.next.complexity, a.next.fellowContrast]).toEqual([7, 4, 0.35]);
      expect(a.next.gamesPlayed).toBe(1);
      expect(a.next.history).toHaveLength(1);
    }
    expect(applyResult(p, goodGame(p, { score: 5000 }), false).next.bestScore).toBe(5000);
  });
});

describe("adaptive sessions over time", () => {
  it("alternating results never leave the tested bounds for speed, contrast and pieces", () => {
    let p = profile({ mode: "dichoptic" });
    let seed = 7;
    for (let i = 0; i < 500; i++) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      const game = seed % 3 === 0 ? badGame(p) : seed % 3 === 1 ? goodGame(p) : result(p, { lines: 2 });
      p = adapt(p, game).next;
      expect(p.speed).toBeGreaterThanOrEqual(BOUNDS.speed.min);
      expect(p.speed).toBeLessThanOrEqual(BOUNDS.speed.max);
      expect(Number.isInteger(p.speed)).toBe(true);
      expect(p.complexity).toBeGreaterThanOrEqual(BOUNDS.complexity.min);
      expect(p.complexity).toBeLessThanOrEqual(BOUNDS.complexity.max);
      expect(p.fellowContrast).toBeGreaterThanOrEqual(BOUNDS.fellowContrast.min);
      expect(p.fellowContrast).toBeLessThanOrEqual(BOUNDS.fellowContrast.max);
    }
  });

  it("each session moves every setting by at most one step", () => {
    const p = profile({ mode: "dichoptic", speed: 6, complexity: 3, fellowContrast: 0.6 });
    for (const g of [goodGame(p), badGame(p)]) {
      const n = adapt(p, g).next;
      expect(Math.abs(n.speed - p.speed)).toBe(BOUNDS.speed.step);
      expect(Math.abs(n.complexity - p.complexity)).toBe(BOUNDS.complexity.step);
      expect(Math.abs(n.fellowContrast - p.fellowContrast)).toBeCloseTo(BOUNDS.fellowContrast.step, 5);
    }
  });
});
