/**
 * History view logic (no DOM): filtering by setup, per-eye series, trend lines and the
 * acuity "normal variation" mark.
 *
 * Normal variation: the commonly used test–retest limit for logMAR acuity is about
 * ±0.1 logMAR (one chart line; e.g. Arditi & Cagenello 1993), so an
 * acuity change smaller than 0.1 logMAR from the previous result of the same eye is marked
 * as within normal variation rather than a real change.
 */
import { linearFit } from "./stats";
import type { DeviceType, StoredResult, TestEye, TestId } from "./types";

export const ACUITY_NORMAL_VARIATION = 0.1;
const DAY = 86_400_000;

export interface Setup {
  deviceType: DeviceType | "all";
  distanceMm: number | "all";
}

/** Distances within 2 cm count as the same setup (slider rounding, re-calibration). */
export const sameDistance = (a: number, b: number) => Math.abs(a - b) <= 20;

export function filterResults(results: StoredResult[], test: TestId, setup: Setup): StoredResult[] {
  return results.filter(
    (r) =>
      r.test === test &&
      (setup.deviceType === "all" || r.deviceType === setup.deviceType) &&
      (setup.distanceMm === "all" || sameDistance(r.distanceMm, setup.distanceMm)),
  );
}

/** The setups that appear in the results, for the filter menus. */
export function setupOptions(results: StoredResult[]): { deviceTypes: DeviceType[]; distancesMm: number[] } {
  const deviceTypes = [...new Set(results.map((r) => r.deviceType))];
  const distancesMm: number[] = [];
  for (const d of results.map((r) => r.distanceMm).sort((a, b) => a - b)) if (!distancesMm.some((x) => sameDistance(x, d))) distancesMm.push(d);
  return { deviceTypes, distancesMm };
}

export interface Point {
  id: string;
  t: number; // ms since epoch
  value: number;
  /** Change from the previous point of the same eye (null for the first). */
  change: number | null;
  /** Acuity only: the change is smaller than normal test–retest variation. */
  withinNormal: boolean;
  r: StoredResult;
}

export interface Series {
  eye: TestEye;
  points: Point[];
  /** Ordinary least-squares trend, value per day, or null with fewer than 2 points / one day. */
  trend: { slopePerYear: number; at(t: number): number } | null;
}

export function seriesFor(results: StoredResult[], test: TestId): Series[] {
  const eyes: TestEye[] = ["right", "left", "both"];
  const out: Series[] = [];
  for (const eye of eyes) {
    const rs = results.filter((r) => r.test === test && r.eye === eye && typeof r.result === "number").sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    if (!rs.length) continue;
    const points: Point[] = rs.map((r, i) => {
      const value = r.result as number;
      const change = i === 0 ? null : value - (rs[i - 1].result as number);
      return { id: r.id, t: Date.parse(r.at), value, change, withinNormal: test === "acuity" && change !== null && Math.abs(change) < ACUITY_NORMAL_VARIATION - 1e-9, r };
    });
    out.push({ eye, points, trend: trendOf(points, test) });
  }
  return out;
}

function trendOf(points: Point[], test: TestId): Series["trend"] {
  const t0 = points[0]?.t ?? 0;
  // Stereo thresholds are compared on a log scale (as they are plotted).
  const y = (v: number) => (test === "stereo" ? Math.log10(v) : v);
  const fit = linearFit(points.map((p) => ({ x: (p.t - t0) / DAY, y: y(p.value) })));
  if (!fit || points[points.length - 1].t - t0 < DAY) return null;
  const at = (t: number) => {
    const v = fit.intercept + fit.slope * ((t - t0) / DAY);
    return test === "stereo" ? 10 ** v : v;
  };
  return { slopePerYear: test === "stereo" ? at(t0 + 365 * DAY) / at(t0) : fit.slope * 365, at };
}

/** Plain-language trend, or null when there is no trend line. */
export function describeTrend(test: TestId, s: Series): string | null {
  if (!s.trend) return null;
  const k = s.trend.slopePerYear;
  if (test === "acuity") return `${k <= 0 ? "Improving" : "Worsening"} ${Math.abs(k).toFixed(2)} logMAR per year`;
  if (test === "contrast") return `${k >= 0 ? "Improving" : "Worsening"} ${Math.abs(k).toFixed(2)} logCS per year`;
  if (test === "stereo") return `${k <= 1 ? "Improving" : "Worsening"}: ×${k.toFixed(2)} per year`;
  if (test === "balance") return `${k >= 0 ? "Closer to even" : "Further from even"}: ${Math.abs(Math.round(k * 100))} points per year`;
  return null;
}

/** Worth 4-dot timeline: near and distance categories per result. */
export function worthTimeline(results: StoredResult[]): { id: string; t: number; near: string; far: string }[] {
  return results
    .filter((r) => r.test === "worth4")
    .map((r) => {
      const [near, far] = String(r.result).split("/");
      return { id: r.id, t: Date.parse(r.at), near: near ?? "unclear", far: far ?? "unclear" };
    })
    .sort((a, b) => a.t - b.t);
}
