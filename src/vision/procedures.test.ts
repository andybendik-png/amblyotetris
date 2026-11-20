import { describe, expect, it } from "vitest";
import { createRng } from "../game/rng";
import {
  ACUITY_TRIALS, BALANCE_LEVELS, CANT, acuityProcedure, balanceProcedure, contrastProcedure, stereoProcedure,
  worthCategory, worthProcedure, type Procedure,
} from "./procedures";

/** Answer with an observer who sees everything easier than `ok(stim)`. */
function runTo(p: Procedure, answer: (s: NonNullable<Procedure["current"]>) => string, cap = 200) {
  let n = 0;
  while (!p.done && n++ < cap) p.respond(answer(p.current!));
  return p;
}

describe("acuity procedure", () => {
  it("runs 24 trials and converges on a sharp observer's threshold", () => {
    const p = runTo(acuityProcedure({ min: -0.3, max: 1.0 }, createRng(1)), (s) =>
      s.kind === "landolt" && s.logmar >= 0.2 ? String(s.orientation) : CANT,
    );
    expect(p.trials).toHaveLength(ACUITY_TRIALS);
    expect(p.result() as number).toBeGreaterThan(0.05);
    expect(p.result() as number).toBeLessThan(0.3);
  });
  it("'can't see it' counts as wrong", () => {
    const p = acuityProcedure({ min: -0.3, max: 1.0 }, createRng(2));
    p.respond(CANT);
    expect(p.trials[0].correct).toBe(false);
  });
  it("orientations are random over all 8", () => {
    const p = acuityProcedure({ min: -0.3, max: 1.0 }, createRng(3), 400);
    const seen = new Set<number>();
    runTo(p, (s) => {
      if (s.kind === "landolt") seen.add(s.orientation);
      return "0";
    }, 400);
    expect(seen.size).toBe(8);
  });
});

describe("contrast procedure", () => {
  it("reports logCS for an observer who sees 2 % and above", () => {
    const p = runTo(contrastProcedure({ minWeber: 0.002 }, 1.5, createRng(4)), (s) =>
      s.kind === "landolt" && s.weber >= 0.02 ? String(s.orientation) : CANT,
    );
    expect(p.result() as number).toBeGreaterThan(1.5);
    expect(p.result() as number).toBeLessThan(1.85);
  });
  it("never shows less than the screen's minimum contrast", () => {
    const p = runTo(contrastProcedure({ minWeber: 0.01 }, 1.5, createRng(5)), (s) => (s.kind === "landolt" ? String(s.orientation) : "x"));
    expect(Math.min(...p.trials.map((t) => t.stim))).toBeGreaterThanOrEqual(-2 - 1e-9);
  });
});

describe("stereo procedure", () => {
  it("finds the disparity an observer needs (pixels)", () => {
    const p = runTo(stereoProcedure(32, createRng(6)), (s) => (s.kind === "rds" && s.disparityPx >= 4 ? String(s.position * 2) : CANT));
    expect(p.result() as number).toBeGreaterThanOrEqual(3);
    expect(p.result() as number).toBeLessThanOrEqual(5);
  });
  it("only uses whole-pixel disparities up to the maximum", () => {
    const p = runTo(stereoProcedure(10, createRng(7)), () => CANT);
    for (const t of p.trials) {
      expect(Number.isInteger(t.stim)).toBe(true);
      expect(t.stim).toBeLessThanOrEqual(10);
    }
  });
  it("a perfect observer ends at the 1-pixel floor", () => {
    const p = runTo(stereoProcedure(32, createRng(8)), (s) => (s.kind === "rds" ? String(s.position * 2) : CANT));
    expect(p.trials.at(-1)!.stim).toBe(1);
  });
});

describe("Worth four-dot", () => {
  it("maps dot counts to categories by lens", () => {
    expect(worthCategory("4", "left")).toBe("fusion");
    expect(worthCategory("5", "left")).toBe("diplopia");
    // Red lens on the left: 2 dots = only the red-lens (left) eye seen → right eye suppressed.
    expect(worthCategory("2", "left")).toBe("suppress-right");
    expect(worthCategory("3", "left")).toBe("suppress-left");
    expect(worthCategory("2", "right")).toBe("suppress-left");
    expect(worthCategory(CANT, "right")).toBe("unclear");
  });
  it("asks near then distance size and joins the categories", () => {
    const p = worthProcedure("left", undefined, createRng(9));
    const sizes: number[] = [];
    runTo(p, (s) => {
      if (s.kind === "worth4") sizes.push(s.sizeDeg);
      return sizes.length === 1 ? "4" : "2";
    });
    expect(sizes).toEqual([6, 1.25]);
    expect(p.result()).toBe("fusion/suppress-right");
  });
});

describe("balance procedure", () => {
  it("weak and fellow orientations always differ", () => {
    const p = balanceProcedure(createRng(10));
    runTo(p, (s) => {
      if (s.kind === "balance") expect(s.weakOrientation).not.toBe(s.fellowOrientation);
      return CANT;
    }, 70);
  });
  it("converges where the observer switches from the weak to the fellow eye", () => {
    // Fellow eye wins above 0.42 contrast.
    const p = runTo(balanceProcedure(createRng(11)), (s) =>
      s.kind === "balance" ? String(s.fellowContrast > 0.42 ? s.fellowOrientation : s.weakOrientation) : CANT,
    );
    expect(p.result() as number).toBeGreaterThanOrEqual(0.35);
    expect(p.result() as number).toBeLessThanOrEqual(0.5);
    expect(BALANCE_LEVELS).toContain(p.trials[0].stim);
  });
  it("stops after at most 60 presentations even if nothing moves the staircase", () => {
    const p = runTo(balanceProcedure(createRng(12)), () => CANT);
    expect(p.done).toBe(true);
    expect(p.trials.length).toBe(60);
  });
});
