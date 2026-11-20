import { describe, expect, it } from "vitest";
import { addPending, applyPending, clearPending, inkFromStrength, loadGlasses, loadPending, saveGlasses, strengthFromInk } from "./settings";

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), };
}

describe("lens inks", () => {
  it("round-trips strength and keeps the lens channel at the board value", () => {
    const red = inkFromStrength("red", 0.68, "#e8e8e8");
    expect(red.slice(1, 3)).toBe("e8");
    expect(strengthFromInk("red", red, "#e8e8e8")).toBeCloseTo(0.68, 2);
    const cyan = inkFromStrength("cyan", 0.5, "#e8e8e8");
    expect(cyan.slice(3)).toBe("e8e8");
    expect(strengthFromInk("cyan", cyan, "#e8e8e8")).toBeCloseTo(0.5, 2);
  });
  it("default game colours are about 0.68 strength", () => {
    expect(strengthFromInk("red", "#e84a4a", "#e8e8e8")).toBeCloseTo(0.68, 2);
  });
});

describe("stored records", () => {
  it("glasses calibration round-trips and rejects junk", () => {
    const s = mem();
    expect(loadGlasses(s)).toBeNull();
    saveGlasses({ red: "#e84a4a", cyan: "#4ae8e8", redEye: "right", at: "2026-01-01T00:00:00Z" }, s);
    expect(loadGlasses(s)?.redEye).toBe("right");
    s.setItem("amblyotetris.glassesCal.v1", JSON.stringify({ red: "red" }));
    expect(loadGlasses(s)).toBeNull();
  });
  it("pending settings merge, validate and clear", () => {
    const s = mem();
    addPending({ fellowContrast: 0.55 }, s);
    addPending({ redEye: "right" }, s);
    expect(loadPending(s)).toEqual({ fellowContrast: 0.55, redEye: "right" });
    addPending({ fellowContrast: 7 }, s);
    expect(loadPending(s).fellowContrast).toBeUndefined();
    clearPending(s);
    expect(loadPending(s)).toEqual({});
  });
  it("applyPending only changes what is set", () => {
    const p = { fellowContrast: 0.8, redEye: "left" as const, weakEye: "right" as const, speed: 3 };
    expect(applyPending(p, {})).toBeNull();
    expect(applyPending(p, { fellowContrast: 0.4 })).toEqual({ ...p, fellowContrast: 0.4 });
  });
});
