import { describe, expect, it } from "vitest";
import {
  DEVICE_KEY, addLocalResult, loadDevice, loadLocalResults, removeLocalResults, sanitizeResult, saveDevice, setLocalNote,
} from "./records";
import { sampleResult } from "./fixtures";
import { resultToDoc, docToResult } from "../lib/eyeTestsCloud";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("device calibration storage", () => {
  it("round-trips and rejects nonsense", () => {
    const s = memory();
    const d = { v: 1 as const, deviceType: "phone" as const, cssPxPerMm: 6.1, dpr: 3, distanceMm: 400, method: "diagonal" as const, diagonalInches: 6.1, calibratedAt: "2026-11-20T10:00:00Z" };
    saveDevice(d, s);
    expect(loadDevice(s)).toEqual(d);
    s.setItem(DEVICE_KEY, JSON.stringify({ ...d, cssPxPerMm: 0 }));
    expect(loadDevice(s)).toBeNull();
    s.setItem(DEVICE_KEY, "{bad json");
    expect(loadDevice(s)).toBeNull();
  });
});

describe("result validation", () => {
  it("keeps a valid result and recomputes unit and trial count", () => {
    const r = sanitizeResult({ ...sampleResult(), unit: "arcsec", trialCount: 99 })!;
    expect(r.unit).toBe("logMAR");
    expect(r.trialCount).toBe(2);
  });
  it("rejects unknown tests, eyes, empty or too many runs", () => {
    expect(sanitizeResult({ ...sampleResult(), test: "flash" })).toBeNull();
    expect(sanitizeResult({ ...sampleResult(), eye: "middle" })).toBeNull();
    expect(sanitizeResult({ ...sampleResult(), runs: [] })).toBeNull();
    const run = sampleResult().runs[0];
    expect(sanitizeResult({ ...sampleResult(), runs: [run, run, run] })).toBeNull();
  });
  it("drops glasses calibration when glasses were off, validates it when on", () => {
    const cal = { red: "#E84A4A", cyan: "#4ae8e8", redEye: "left" };
    expect(sanitizeResult({ ...sampleResult(), glassesCal: cal })!.glassesCal).toBeNull();
    expect(sanitizeResult({ ...sampleResult({ test: "stereo" }), glasses: true, glassesCal: cal })!.glassesCal).toEqual({ ...cal, red: "#e84a4a" });
    expect(sanitizeResult({ ...sampleResult(), glasses: true, glassesCal: { ...cal, red: "red" } })!.glassesCal).toBeNull();
  });
});

describe("local results", () => {
  it("adds, notes and removes", () => {
    const s = memory();
    const a = addLocalResult(sampleResult(), s);
    addLocalResult(sampleResult({ eye: "left" }), s);
    expect(loadLocalResults(s)).toHaveLength(2);
    setLocalNote(a.id, "tired", s);
    expect(loadLocalResults(s).find((r) => r.id === a.id)!.note).toBe("tired");
    removeLocalResults([a.id], s);
    expect(loadLocalResults(s).map((r) => r.eye)).toEqual(["left"]);
  });
});

describe("cloud mapping", () => {
  it("round-trips through the Firestore document shape", () => {
    const d = resultToDoc(sampleResult());
    expect(d.methodVersion).toBe(1);
    expect(docToResult("x", d)).toEqual({ ...sampleResult(), id: "x" });
  });
});
