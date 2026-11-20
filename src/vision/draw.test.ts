import { describe, expect, it } from "vitest";
import { balanceMasks, composeDichoptic, contrastColor, inLandolt, minWeber, rdsMasks, srgbToLinear, worthMasks } from "./draw";

describe("bit-stealing contrast", () => {
  it("sRGB linearisation endpoints", () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(255)).toBeCloseTo(1, 9);
    expect(srgbToLinear(128)).toBeCloseTo(0.2158, 3);
  });
  it("hits target contrasts closely", () => {
    for (const w of [0.5, 0.1, 0.03, 0.01]) {
      const c = contrastColor(w);
      expect(Math.abs(c.weber - w) / w).toBeLessThan(0.08);
    }
    expect(contrastColor(1).rgb).toEqual([0, 0, 0]);
  });
  it("is finer than plain grey and supports logCS above 2", () => {
    expect(minWeber()).toBeLessThan(0.002);
    expect(-Math.log10(minWeber())).toBeGreaterThan(2.5);
  });
});

describe("Landolt geometry", () => {
  const g = 10;
  it("ring with stroke = gap, outer Ø = 5 × gap", () => {
    expect(inLandolt(0, -20, g, 0)).toBe(true); // top of ring
    expect(inLandolt(0, 0, g, 0)).toBe(false); // centre hole
    expect(inLandolt(0, -26, g, 0)).toBe(false); // outside
  });
  it("gap is on the right for orientation 0 and on top for orientation 2", () => {
    expect(inLandolt(20, 0, g, 0)).toBe(false);
    expect(inLandolt(-20, 0, g, 0)).toBe(true);
    expect(inLandolt(0, -20, g, 2)).toBe(false);
    expect(inLandolt(20, 0, g, 2)).toBe(true);
  });
  it("gap width equals g", () => {
    expect(inLandolt(20, 4.9, g, 0)).toBe(false);
    expect(inLandolt(20, 5.1, g, 0)).toBe(true);
  });
});

describe("random-dot stereogram", () => {
  it("differs between eyes only around the shifted square", () => {
    const m = rdsMasks(120, 2, 3, 0, 42);
    let diffOutside = 0;
    for (let y = 0; y < 120; y++)
      for (let x = 0; x < 120; x++) if (x < 60 && m.left[y * 120 + x] !== m.right[y * 120 + x]) diffOutside++;
    expect(diffOutside).toBe(0); // square is on the right half
  });
  it("left image inside the square is the right image shifted by the disparity", () => {
    const m = rdsMasks(120, 2, 3, 0, 7);
    // Square for position 0: x from 70..110, y from 40..80.
    for (let y = 45; y < 75; y++)
      for (let x = 80; x < 105; x++) expect(m.left[y * 120 + x]).toBe(m.right[y * 120 + x - 3]);
  });
  it("about half the dots are on", () => {
    const m = rdsMasks(200, 1, 2, 1, 3);
    const on = m.right.reduce((a, b) => a + b, 0) / m.right.length;
    expect(on).toBeGreaterThan(0.45);
    expect(on).toBeLessThan(0.55);
  });
});

describe("dichoptic composition", () => {
  const inks = { red: "#e84a4a", cyan: "#4ae8e8", board: "#e8e8e8", redEye: "left" as const };
  it("left-only (red-lens eye) pixels use the cyan ink, right-only the red ink, both are dark", () => {
    const masks = { w: 4, h: 1, left: new Float32Array([0, 1, 0, 1]), right: new Float32Array([0, 0, 1, 1]) };
    const px = Array.from(composeDichoptic(masks, inks));
    expect(px.slice(0, 3)).toEqual([232, 232, 232]);
    expect(px.slice(4, 7)).toEqual([74, 232, 232]);
    expect(px.slice(8, 11)).toEqual([232, 74, 74]);
    expect(px.slice(12, 15)).toEqual([74, 74, 74]);
  });
  it("Worth dots: red-lens eye sees 2 dots, cyan-lens eye 3", () => {
    const m = worthMasks(100, 0, "left");
    const blobs = (mask: Float32Array) => {
      // count connected dots by sampling the 4 dot centres
      const r = 50 - 14;
      return [[50, 50 - r], [50 + r, 50], [50, 50 + r], [50 - r, 50]].filter(([x, y]) => mask[Math.round(y) * 100 + Math.round(x)] > 0.5).length;
    };
    expect(blobs(m.left)).toBe(2);
    expect(blobs(m.right)).toBe(3);
  });
  it("balance masks: weak eye full, fellow scaled", () => {
    const m = balanceMasks(10, "right", 0, 4, 0.4);
    expect(Math.max(...m.right)).toBe(1);
    expect(Math.max(...m.left)).toBeCloseTo(0.4, 6);
  });
});
