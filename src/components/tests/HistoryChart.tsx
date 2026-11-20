"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Series } from "@/vision/history";
import type { TestEye } from "@/vision/types";

/** Series colours: categorical slots 1 and 2 of the validated dataviz palette (not the lens colours, to avoid confusion). */
export const EYE_COLOR: Record<TestEye, string> = { right: "#2a78d6", left: "#eb6834", both: "#2a78d6" };

export interface YScale {
  /** Value → 0 (bottom) .. 1 (top). */
  norm(v: number): number;
  ticks: number[];
  format(v: number): string;
  /** Short axis note, e.g. "better ↑". */
  note: string;
}

const H = 220;
const M = { top: 12, right: 14, bottom: 26, left: 46 };
const DAY = 86_400_000;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(260, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

const fmtDate = (t: number, withYear = false) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });

export function timeDomain(ts: number[]): [number, number] {
  const lo = Math.min(...ts);
  const hi = Math.max(...ts);
  return hi - lo < DAY ? [lo - DAY / 2, hi + DAY / 2] : [lo - (hi - lo) * 0.04, hi + (hi - lo) * 0.04];
}

/**
 * Line chart over time with a crosshair that snaps to the nearest result; arrow keys move it
 * when the chart has focus. `hollow` points are drawn as rings (acuity: within normal variation).
 */
export function LineChart({ series, y, label, tooltip }: { series: Series[]; y: YScale; label: string; tooltip(t: number): ReactNode }) {
  const { ref, w } = useWidth();
  const all = useMemo(() => series.flatMap((s) => s.points).sort((a, b) => a.t - b.t), [series]);
  const [hover, setHover] = useState<number | null>(null);
  const [t0, t1] = timeDomain(all.map((p) => p.t));
  const iw = w - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const X = (t: number) => M.left + ((t - t0) / (t1 - t0)) * iw;
  const Y = (v: number) => M.top + (1 - Math.min(1, Math.max(0, y.norm(v)))) * ih;
  const nTicks = Math.min(4, Math.max(2, Math.floor(iw / 110)));
  const xTicks = all.length ? Array.from({ length: nTicks }, (_, i) => t0 + ((t1 - t0) * (i + 0.5)) / nTicks) : [];
  const nearest = (px: number) => {
    let best = 0;
    for (let i = 1; i < all.length; i++) if (Math.abs(X(all[i].t) - px) < Math.abs(X(all[best].t) - px)) best = i;
    return best;
  };
  const h = hover !== null ? all[hover] : null;
  const tipLeft = h ? Math.min(Math.max(0, X(h.t) - 110), w - 220) : 0;

  return (
    <div className="chart" ref={ref}>
      <svg
        width={w}
        height={H}
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(nearest(e.clientX - r.left));
        }}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const d = e.key === "ArrowRight" ? 1 : -1;
            setHover((i) => Math.min(all.length - 1, Math.max(0, i === null ? (d > 0 ? 0 : all.length - 1) : i + d)));
          }
        }}
      >
        {y.ticks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={w - M.right} y1={Y(v)} y2={Y(v)} className="chart-grid" />
            <text x={M.left - 6} y={Y(v)} className="chart-tick" textAnchor="end" dominantBaseline="middle">
              {y.format(v)}
            </text>
          </g>
        ))}
        <text x={4} y={M.top - 2} className="chart-tick" dominantBaseline="hanging" transform={`rotate(-90 4 ${M.top - 2})`} textAnchor="end">
          {y.note}
        </text>
        {xTicks.map((t) => (
          <text key={t} x={X(t)} y={H - 8} className="chart-tick" textAnchor="middle">
            {fmtDate(t, t1 - t0 > 300 * DAY)}
          </text>
        ))}
        {series.map((s) =>
          s.trend ? (
            <line key={`tr-${s.eye}`} x1={X(s.points[0].t)} x2={X(s.points[s.points.length - 1].t)} y1={Y(s.trend.at(s.points[0].t))} y2={Y(s.trend.at(s.points[s.points.length - 1].t))} stroke={EYE_COLOR[s.eye]} strokeWidth={1.5} strokeDasharray="5 4" opacity={0.75} />
          ) : null,
        )}
        {series.map((s) => (
          <polyline key={`l-${s.eye}`} points={s.points.map((p) => `${X(p.t)},${Y(p.value)}`).join(" ")} fill="none" stroke={EYE_COLOR[s.eye]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {h && <line x1={X(h.t)} x2={X(h.t)} y1={M.top} y2={M.top + ih} className="chart-crosshair" />}
        {series.map((s) =>
          s.points.map((p) => (
            <circle
              key={p.id}
              cx={X(p.t)}
              cy={Y(p.value)}
              r={p.withinNormal ? 3.5 : 4.5}
              fill={p.withinNormal ? "var(--surface)" : EYE_COLOR[s.eye]}
              stroke={p.withinNormal ? EYE_COLOR[s.eye] : "var(--surface)"}
              strokeWidth={2}
            />
          )),
        )}
      </svg>
      {h && (
        <div className="chart-tip" style={{ left: tipLeft }} role="status">
          <div className="chart-tip-date">{new Date(h.t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</div>
          {tooltip(h.t)}
        </div>
      )}
    </div>
  );
}

/** Dot plot of categories over time (four-dot test): near = filled dot, distance = ring. */
export function CategoryChart({ rows, items, label, tooltip }: { rows: { key: string; label: string }[]; items: { id: string; t: number; near: string; far: string }[]; label: string; tooltip(t: number): ReactNode }) {
  const { ref, w } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const left = Math.min(170, w * 0.42);
  const rowH = 30;
  const height = rows.length * rowH + 30;
  const [t0, t1] = timeDomain(items.map((i) => i.t));
  const X = (t: number) => left + ((t - t0) / (t1 - t0)) * (w - left - 14);
  const Y = (k: string) => 8 + Math.max(0, rows.findIndex((r) => r.key === k)) * rowH + rowH / 2;
  const h = hover !== null ? items[hover] : null;
  return (
    <div className="chart" ref={ref}>
      <svg
        width={w}
        height={height}
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
          let best = 0;
          items.forEach((it, i) => {
            if (Math.abs(X(it.t) - px) < Math.abs(X(items[best].t) - px)) best = i;
          });
          setHover(best);
        }}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const d = e.key === "ArrowRight" ? 1 : -1;
            setHover((i) => Math.min(items.length - 1, Math.max(0, i === null ? 0 : i + d)));
          }
        }}
      >
        {rows.map((r) => (
          <g key={r.key}>
            <line x1={left} x2={w - 14} y1={Y(r.key)} y2={Y(r.key)} className="chart-grid" />
            <text x={left - 8} y={Y(r.key)} className="chart-tick" textAnchor="end" dominantBaseline="middle">
              {r.label}
            </text>
          </g>
        ))}
        {[t0 + (t1 - t0) * 0.1, t0 + (t1 - t0) * 0.9].map((t) => (
          <text key={t} x={X(t)} y={height - 6} className="chart-tick" textAnchor="middle">
            {fmtDate(t, t1 - t0 > 300 * DAY)}
          </text>
        ))}
        {h && <line x1={X(h.t)} x2={X(h.t)} y1={4} y2={height - 20} className="chart-crosshair" />}
        {items.map((it) => (
          <g key={it.id}>
            <circle cx={X(it.t)} cy={Y(it.near) - 5} r={4.5} fill={EYE_COLOR.both} stroke="var(--surface)" strokeWidth={2} />
            <circle cx={X(it.t)} cy={Y(it.far) + 5} r={3.5} fill="var(--surface)" stroke={EYE_COLOR.both} strokeWidth={2} />
          </g>
        ))}
      </svg>
      {h && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(0, X(h.t) - 110), w - 220) }} role="status">
          <div className="chart-tip-date">{new Date(h.t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</div>
          {tooltip(h.t)}
        </div>
      )}
    </div>
  );
}
