"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ACUITY_NORMAL_VARIATION, describeTrend, filterResults, sameDistance, seriesFor, setupOptions, worthTimeline, type Series, type Setup } from "@/vision/history";
import { loadDevice } from "@/vision/records";
import { EYE_LABEL, WORTH_LABELS, formatResult } from "@/vision/session";
import { TEST_IDS, TEST_INFO, type DeviceType, type StoredResult, type TestId } from "@/vision/types";
import { SiteHeader } from "../SiteHeader";
import { CategoryChart, EYE_COLOR, LineChart, type YScale } from "./HistoryChart";
import { useEyeTestStore } from "./useEyeTestStore";

const DEVICE_LABEL: Record<DeviceType, string> = { phone: "Phone", tablet: "Tablet", laptop: "Laptop", desktop: "Desktop" };
const HOUR = 3_600_000;

function linearScale(values: number[], invert: boolean, step0: number, pad: number, note: string, format: (v: number) => string): YScale {
  let lo = Math.floor((Math.min(...values) - pad) / step0) * step0;
  let hi = Math.ceil((Math.max(...values) + pad) / step0) * step0;
  if (hi - lo < step0 * 2) hi = lo + step0 * 2;
  const step = (hi - lo) / step0 > 6 ? step0 * 2 : step0;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return { norm: (v) => (invert ? (hi - v) / (hi - lo) : (v - lo) / (hi - lo)), ticks, format, note };
}

function scaleFor(test: TestId, values: number[]): YScale {
  if (test === "acuity") return linearScale(values, true, 0.1, 0.05, "logMAR, better ↑", (v) => v.toFixed(1));
  if (test === "contrast") return linearScale(values, false, 0.1, 0.05, "logCS, better ↑", (v) => v.toFixed(1));
  if (test === "balance") return { norm: (v) => v, ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => `${Math.round(v * 100)}%`, note: "more even ↑" };
  // stereo: log scale, smaller thresholds (better) at the top
  const lo = Math.log10(Math.min(...values) / 1.4);
  const hi = Math.log10(Math.max(...values) * 1.4);
  const span = Math.max(hi - lo, 0.3);
  const ticks = [10, 20, 40, 60, 100, 200, 400, 800, 1600, 3200, 6400].filter((v) => Math.log10(v) >= lo && Math.log10(v) <= lo + span);
  return { norm: (v) => (lo + span - Math.log10(v)) / span, ticks, format: (v) => String(v), note: "arcsec, better ↑" };
}

const fmtChange = (test: TestId, c: number) =>
  test === "stereo" ? `${c > 0 ? "+" : ""}${Math.round(c)} arcsec` : test === "balance" ? `${c > 0 ? "+" : ""}${Math.round(c * 100)} points` : `${c > 0 ? "+" : ""}${c.toFixed(2)}`;

export function HistoryApp() {
  const store = useEyeTestStore();
  const [results, setResults] = useState<StoredResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);

  useEffect(() => {
    if (store.user === undefined) return;
    let live = true;
    store
      .list()
      .then((rs) => live && setResults(rs))
      .catch(() => {
        if (!live) return;
        setError("Results from your account could not be loaded. Showing the ones on this device.");
        import("@/vision/records").then((m) => live && setResults(m.loadLocalResults()));
      });
    return () => {
      live = false;
    };
  }, [store.user, store.list, store.syncNote]);

  const options = useMemo(() => setupOptions(results ?? []), [results]);

  // Default filter: this device's current setup, when there are results for it.
  useEffect(() => {
    if (!results || setup) return;
    const d = loadDevice();
    const match = d && results.some((r) => r.deviceType === d.deviceType && sameDistance(r.distanceMm, d.distanceMm));
    setSetup(match ? { deviceType: d.deviceType, distanceMm: options.distancesMm.find((x) => sameDistance(x, d.distanceMm)) ?? d.distanceMm } : { deviceType: "all", distanceMm: "all" });
  }, [results, setup, options]);

  const shown = results && setup ? results : null;

  return (
    <div className="play-shell">
      <SiteHeader />
      <main className="play-main">
        <div className="wrap tests-wrap">
          <section className="panel" data-testid="history">
            <div className="panel-head">
              <h1 className="tests-title">Eye test history</h1>
              <Link className="btn btn-secondary btn-sm" href="/tests/">
                Eye tests
              </Link>
            </div>
            <p className="muted">
              Results over time for each eye. By default only results from this device&apos;s setup (device type and distance) are shown, so they compare like with like.
            </p>
            {store.syncNote && <p className="notice">{store.syncNote}</p>}
            {error && <p className="error">{error}</p>}
            {shown && setup && results!.length > 0 && (
              <div className="filter-row">
                <label>
                  <span className="field-label">Device</span>
                  <select className="input" value={setup.deviceType} onChange={(e) => setSetup({ ...setup, deviceType: e.target.value as Setup["deviceType"] })} data-testid="filter-device">
                    <option value="all">All devices</option>
                    {options.deviceTypes.map((d) => (
                      <option key={d} value={d}>
                        {DEVICE_LABEL[d]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="field-label">Distance</span>
                  <select className="input" value={String(setup.distanceMm)} onChange={(e) => setSetup({ ...setup, distanceMm: e.target.value === "all" ? "all" : Number(e.target.value) })} data-testid="filter-distance">
                    <option value="all">All distances</option>
                    {options.distancesMm.map((d) => (
                      <option key={d} value={d}>
                        {Math.round(d / 10)} cm
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </section>

          {!shown ? (
            <section className="panel">
              <p className="muted">Loading results…</p>
            </section>
          ) : results!.length === 0 ? (
            <section className="panel" data-testid="history-empty">
              <p>No results yet.</p>
              <Link className="btn btn-primary" href="/tests/">
                Take a test
              </Link>
            </section>
          ) : (
            TEST_IDS.map((t) => <TestHistory key={t} test={t} results={filterResults(shown, t, setup!)} total={shown.filter((r) => r.test === t).length} />)
          )}
        </div>
      </main>
    </div>
  );
}

function TestHistory({ test, results, total }: { test: TestId; results: StoredResult[]; total: number }) {
  const series = useMemo(() => seriesFor(results, test), [results, test]);
  const title = TEST_INFO[test].name;
  if (!total) return null;
  return (
    <section className="panel" aria-labelledby={`h-${test}`} data-testid={`history-${test}`}>
      <h2 id={`h-${test}`}>{title}</h2>
      {results.length === 0 ? (
        <p className="muted">{total} result{total > 1 ? "s" : ""} from other setups. Change the filter to see them.</p>
      ) : test === "worth4" ? (
        <WorthHistory results={results} />
      ) : (
        <>
          <Legend test={test} series={series} />
          <LineChart series={series} y={scaleFor(test, series.flatMap((s) => s.points.map((p) => p.value)))} label={`${title} over time`} tooltip={(t) => <Tip test={test} series={series} t={t} />} />
          {test === "acuity" && <p className="muted chart-note">Ring markers: change from the previous result is under {ACUITY_NORMAL_VARIATION} logMAR, within normal test-to-test variation.</p>}
          <ResultTable test={test} series={series} />
        </>
      )}
    </section>
  );
}

function Legend({ test, series }: { test: TestId; series: Series[] }) {
  return (
    <ul className="chart-legend">
      {series.map((s) => (
        <li key={s.eye}>
          <svg width="18" height="8" aria-hidden="true">
            <line x1="1" x2="17" y1="4" y2="4" stroke={EYE_COLOR[s.eye]} strokeWidth="2" strokeLinecap="round" />
          </svg>
          <strong>{EYE_LABEL[s.eye]}</strong>
          <span className="muted">
            {" "}
            latest {formatResult({ test, result: s.points[s.points.length - 1].value }).main}
            {describeTrend(test, s) ? ` · trend: ${describeTrend(test, s)}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Tip({ test, series, t }: { test: TestId; series: Series[]; t: number }) {
  return (
    <>
      {series.map((s) => {
        const p = s.points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
        if (Math.abs(p.t - t) > 2 * HOUR) return null;
        return (
          <div key={s.eye} className="chart-tip-row">
            <svg width="14" height="8" aria-hidden="true">
              <line x1="1" x2="13" y1="4" y2="4" stroke={EYE_COLOR[s.eye]} strokeWidth="2" />
            </svg>
            <strong>{formatResult({ test, result: p.value }).main}</strong> <span className="muted">{EYE_LABEL[s.eye]}</span>
            {p.change !== null && (
              <div className="muted">
                {fmtChange(test, p.change)} since previous{p.withinNormal ? ", within normal variation" : ""}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function ResultTable({ test, series }: { test: TestId; series: Series[] }) {
  const rows = series.flatMap((s) => s.points).sort((a, b) => b.t - a.t);
  return (
    <details className="chart-table">
      <summary>Show as table</summary>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Eye</th>
              <th>Result</th>
              <th>Change</th>
              <th>Setup</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{new Date(p.t).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</td>
                <td>{EYE_LABEL[p.r.eye]}</td>
                <td>
                  {formatResult({ test, result: p.value }).main}
                  {p.r.runDiff !== null ? <span className="muted"> (2 runs, diff {fmtChange(test, p.r.runDiff)})</span> : null}
                </td>
                <td>{p.change === null ? "" : `${fmtChange(test, p.change)}${p.withinNormal ? " (normal variation)" : ""}`}</td>
                <td>
                  {DEVICE_LABEL[p.r.deviceType]}, {Math.round(p.r.distanceMm / 10)} cm
                </td>
                <td>{p.r.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const WORTH_ROWS = (["fusion", "suppress-left", "suppress-right", "diplopia", "unclear"] as const).map((key) => ({
  key,
  label: { fusion: "Both together", "suppress-left": "Left eye off", "suppress-right": "Right eye off", diplopia: "Double", unclear: "Unclear" }[key],
}));

function WorthHistory({ results }: { results: StoredResult[] }) {
  const items = worthTimeline(results);
  const label = (k: string) => WORTH_LABELS[k as keyof typeof WORTH_LABELS] ?? k;
  return (
    <>
      <ul className="chart-legend">
        <li>
          <svg width="12" height="12" aria-hidden="true">
            <circle cx="6" cy="6" r="4.5" fill={EYE_COLOR.both} />
          </svg>
          Near (large pattern)
        </li>
        <li>
          <svg width="12" height="12" aria-hidden="true">
            <circle cx="6" cy="6" r="3.5" fill="none" stroke={EYE_COLOR.both} strokeWidth="2" />
          </svg>
          Distance (small pattern)
        </li>
      </ul>
      <CategoryChart
        rows={WORTH_ROWS}
        items={items}
        label="Four-dot fusion over time"
        tooltip={(t) => {
          const it = items.find((i) => i.t === t)!;
          return (
            <>
              <div>
                <strong>Near:</strong> {label(it.near)}
              </div>
              <div>
                <strong>Distance:</strong> {label(it.far)}
              </div>
            </>
          );
        }}
      />
      <details className="chart-table">
        <summary>Show as table</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Near</th>
                <th>Distance</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {[...items].reverse().map((it) => (
                <tr key={it.id}>
                  <td>{new Date(it.t).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{label(it.near)}</td>
                  <td>{label(it.far)}</td>
                  <td>{results.find((r) => r.id === it.id)?.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
