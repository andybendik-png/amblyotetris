import { describe, expect, it } from "vitest";
import {
  arcminToMm, arcminToPx, arcsecToPx, cssPxPerMmFromCard, cssPxPerMmFromDiagonal, landoltSizePx,
  logmarToDecimal, logmarToSnellen, logCSToWeber, mmToArcmin, pxToArcmin, pxToArcsec, smallestLogmar,
  stereoFloorArcsec, weberToLogCS,
} from "./units";

const laptop = { cssPxPerMm: 4.4, dpr: 2, distanceMm: 400 };

describe("visual angle", () => {
  it("1 arcmin at 400 mm is 0.1164 mm", () => {
    expect(arcminToMm(1, 400)).toBeCloseTo(0.11636, 4);
  });
  it("1 degree at 573 mm is ~10 mm", () => {
    expect(arcminToMm(60, 573)).toBeCloseTo(10.0, 1);
  });
  it("mm ↔ arcmin round-trips", () => {
    expect(mmToArcmin(arcminToMm(7.3, 650), 650)).toBeCloseTo(7.3, 9);
  });
  it("arcmin → physical px uses css px/mm × dpr", () => {
    expect(arcminToPx(1, laptop)).toBeCloseTo(0.11636 * 8.8, 3);
    expect(pxToArcmin(arcminToPx(2.5, laptop), laptop)).toBeCloseTo(2.5, 9);
  });
  it("arcsec ↔ px", () => {
    expect(arcsecToPx(60, laptop)).toBeCloseTo(arcminToPx(1, laptop), 9);
    expect(pxToArcsec(1, laptop)).toBeCloseTo(58.6, 1);
  });
});

describe("acuity notation", () => {
  it("logMAR 0 = 6/6 = 1.0", () => {
    expect(logmarToSnellen(0)).toBe("6/6");
    expect(logmarToSnellen(0, 20)).toBe("20/20");
    expect(logmarToDecimal(0)).toBe(1);
  });
  it("logMAR 0.2 ≈ 6/9.5, 0.3 ≈ 6/12, 1.0 = 6/60, -0.1 ≈ 6/5", () => {
    expect(logmarToSnellen(0.3)).toBe("6/12");
    expect(logmarToSnellen(1)).toBe("6/60");
    expect(logmarToSnellen(-0.1)).toBe("6/5");
    expect(logmarToDecimal(0.3)).toBeCloseTo(0.501, 3);
  });
  it("Landolt C: gap = MAR, diameter = 5 × gap", () => {
    const s = landoltSizePx(0, laptop);
    expect(s.gap).toBeCloseTo(1.024, 2);
    expect(s.diameter).toBeCloseTo(5.12, 1);
    expect(landoltSizePx(1, laptop).gap).toBeCloseTo(10.24, 1);
  });
  it("smallest logMAR for a 1 px gap", () => {
    expect(smallestLogmar(laptop)).toBeCloseTo(Math.log10(pxToArcmin(1, laptop)), 9);
    expect(smallestLogmar({ ...laptop, distanceMm: 800 })).toBeLessThan(smallestLogmar(laptop));
  });
});

describe("contrast", () => {
  it("logCS 2.0 = 1 % Weber contrast", () => {
    expect(weberToLogCS(0.01)).toBeCloseTo(2, 9);
    expect(logCSToWeber(1)).toBeCloseTo(0.1, 9);
  });
});

describe("stereo floor", () => {
  it("laptop at 40 cm ≈ 59″, phone (~18 px/mm) ≈ 28″", () => {
    expect(stereoFloorArcsec(laptop)).toBeCloseTo(58.6, 0);
    expect(stereoFloorArcsec({ cssPxPerMm: 6, dpr: 3, distanceMm: 400 })).toBeCloseTo(28.6, 0);
  });
});

describe("screen calibration", () => {
  it("13.3″ 1440×900 css laptop ≈ 5.0 css px/mm", () => {
    expect(cssPxPerMmFromDiagonal(13.3, 1440, 900)).toBeCloseTo(1698.1 / 337.82, 3);
  });
  it("card bar", () => {
    expect(cssPxPerMmFromCard(85.6 * 4)).toBe(4);
  });
});
