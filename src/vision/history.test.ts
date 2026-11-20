import { describe, expect, it } from "vitest";
import { describeTrend, filterResults, sameDistance, seriesFor, setupOptions, worthTimeline } from "./history";
import type { StoredResult } from "./types";

let n = 0;
function res(p: Partial<StoredResult>): StoredResult {
  return {
    v: 1, id: `r${n++}`, at: "2026-01-01T10:00:00Z", test: "acuity", methodVersion: 1, eye: "right", mode: "quick",
    deviceType: "phone", cssPxPerMm: 6, dpr: 3, distanceMm: 400, glasses: false, glassesCal: null,
    result: 0, unit: "logMAR", floor: null, runDiff: null, trialCount: 24, runs: [], note: null, ...p,
  };
}

describe("history", () => {
  it("filters by test, device type and distance (±2 cm)", () => {
    const all = [res({}), res({ distanceMm: 415 }), res({ distanceMm: 500 }), res({ deviceType: "laptop" }), res({ test: "contrast" })];
    expect(filterResults(all, "acuity", { deviceType: "phone", distanceMm: 400 })).toHaveLength(2);
    expect(filterResults(all, "acuity", { deviceType: "all", distanceMm: "all" })).toHaveLength(4);
    expect(sameDistance(400, 421)).toBe(false);
  });

  it("lists distinct setups", () => {
    const o = setupOptions([res({ distanceMm: 500 }), res({ distanceMm: 400 }), res({ distanceMm: 410, deviceType: "laptop" })]);
    expect(o.distancesMm).toEqual([400, 500]);
    expect(o.deviceTypes.sort()).toEqual(["laptop", "phone"]);
  });

  it("marks acuity changes under 0.1 logMAR as normal variation", () => {
    const [s] = seriesFor([res({ at: "2026-01-01T00:00:00Z", result: 0.3 }), res({ at: "2026-01-05T00:00:00Z", result: 0.22 }), res({ at: "2026-01-09T00:00:00Z", result: 0.1 }), res({ at: "2026-01-12T00:00:00Z", result: 0.0 })], "acuity");
    expect(s.points.map((p) => p.withinNormal)).toEqual([false, true, false, false]);
    expect(s.points[2].change).toBeCloseTo(-0.12);
    // exactly 0.1 is a real change
    expect(s.points[3].withinNormal).toBe(false);
  });

  it("splits by eye and fits a trend per year", () => {
    const rs = [
      res({ eye: "right", at: "2026-01-01T00:00:00Z", result: 0.4 }),
      res({ eye: "right", at: "2026-07-02T12:00:00Z", result: 0.3 }),
      res({ eye: "left", at: "2026-01-01T00:00:00Z", result: 0.1 }),
    ];
    const ss = seriesFor(rs, "acuity");
    expect(ss.map((s) => s.eye)).toEqual(["right", "left"]);
    expect(ss[0].trend!.slopePerYear).toBeCloseTo(-0.2, 2);
    expect(ss[1].trend).toBeNull();
    expect(describeTrend("acuity", ss[0])).toBe("Improving 0.20 logMAR per year");
  });

  it("fits stereo trends on a log scale", () => {
    const rs = [res({ test: "stereo", eye: "both", at: "2026-01-01T00:00:00Z", result: 400 }), res({ test: "stereo", eye: "both", at: "2027-01-01T00:00:00Z", result: 200 })];
    const [s] = seriesFor(rs, "stereo");
    expect(s.trend!.slopePerYear).toBeCloseTo(0.5, 3);
    expect(s.trend!.at(Date.parse("2026-07-02T12:00:00Z"))).toBeCloseTo(283, 0);
  });

  it("builds the four-dot timeline", () => {
    expect(worthTimeline([res({ test: "worth4", eye: "both", result: "fusion/suppress-left" })])[0]).toMatchObject({ near: "fusion", far: "suppress-left" });
  });
});
