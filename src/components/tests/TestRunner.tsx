"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { balanceMasks, contrastColor, drawLandolt, fitCanvas, paintMasks, rdsMasks, rgbString, worthMasks, type GlassesInks } from "@/vision/draw";
import type { Procedure, Stimulus } from "@/vision/procedures";
import { shuffle } from "@/vision/stats";
import type { RunRecord } from "@/vision/types";
import { arcminToPx, landoltSizePx, type ScreenGeometry } from "@/vision/units";
import { ChoicePad, ResponsePad } from "./ResponsePad";

const ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const CARDINAL = [0, 2, 4, 6];
const BLANK_MS = 250;

interface Props {
  /** Creates the procedure once the stage size (device pixels, smaller side) is known. */
  create(stageMinPx: number): Procedure;
  geometry: ScreenGeometry;
  inks: GlassesInks;
  weakEye: "left" | "right";
  title: string;
  onDone(run: RunRecord): void;
  onQuit(): void;
}

function draw(ctx: CanvasRenderingContext2D, s: Stimulus | null, g: ScreenGeometry, inks: GlassesInks, weakEye: "left" | "right") {
  const { width: W, height: H } = ctx.canvas;
  const minSide = Math.min(W, H);
  if (!s || s.kind === "landolt") {
    if (!s) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const ink = s.weber >= 1 ? "#000000" : rgbString(contrastColor(s.weber).rgb);
    drawLandolt(ctx, W / 2, H / 2, landoltSizePx(s.logmar, g).gap, s.orientation, ink, "#ffffff");
    return;
  }
  if (s.kind === "rds") {
    const size = Math.min(900, Math.floor(minSide * 0.92));
    const dot = Math.max(2, Math.round(arcminToPx(4, g)));
    paintMasks(ctx, rdsMasks(size, dot, s.disparityPx, s.position, s.seed), inks);
  } else if (s.kind === "worth4") {
    const px = Math.min(minSide * 0.9, arcminToPx(s.sizeDeg * 60, g));
    paintMasks(ctx, worthMasks(px, s.rotation, inks.redEye), inks);
  } else {
    const gap = Math.min(landoltSizePx(s.logmar, g).gap, (minSide * 0.8) / 5);
    paintMasks(ctx, balanceMasks(gap, weakEye, s.weakOrientation, s.fellowOrientation, s.fellowContrast), inks);
  }
}

export function TestRunner({ create, geometry, inks, weakEye, title, onDone, onQuit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [proc, setProc] = useState<Procedure | null>(null);
  const [stim, setStim] = useState<Stimulus | null>(null);
  const [blank, setBlank] = useState(false);
  const [count, setCount] = useState(0);
  const finished = useRef(false);

  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = fitCanvas(c);
    if (!ctx) return;
    const p = create(Math.min(c.width, c.height));
    setProc(p);
    setStim(p.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const repaint = useCallback(() => {
    const c = canvas.current;
    const ctx = c && fitCanvas(c);
    if (!ctx) return;
    if (blank || !stim) {
      ctx.fillStyle = stim && stim.kind !== "landolt" ? inks.board : "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
    } else draw(ctx, stim, geometry, inks, weakEye);
  }, [blank, stim, geometry, inks, weakEye]);

  useEffect(() => {
    repaint();
    window.addEventListener("resize", repaint);
    return () => window.removeEventListener("resize", repaint);
  }, [repaint]);

  const answer = useCallback(
    (a: string) => {
      if (!proc || blank || finished.current) return;
      proc.respond(a);
      setCount((n) => n + 1);
      if (proc.done) {
        finished.current = true;
        onDone({ result: proc.result(), trials: [...proc.trials] });
        return;
      }
      setBlank(true);
      window.setTimeout(() => {
        setStim(proc.current);
        setBlank(false);
      }, BLANK_MS);
    },
    [proc, blank, onDone],
  );

  const kind = stim?.kind;
  const worthChoices = useMemo(
    () => shuffle(["2", "3", "4", "5"]).map((v) => ({ value: v, label: `${v} dots` })),
    // New order for every presentation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stim],
  );
  const stageBg = kind && kind !== "landolt" ? inks.board : "#ffffff";

  return (
    <div className="test-shell" data-testid="test-runner">
      <div className="test-bar">
        <span>
          <strong>{title}</strong> <span className="muted">· answer {count + 1}</span>
        </span>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onQuit} data-testid="test-quit">
          Stop
        </button>
      </div>
      <div className="test-stage" ref={stage} style={{ background: stageBg }}>
        <canvas ref={canvas} className="test-canvas" data-testid="stimulus" data-stim={stim ? JSON.stringify(stim) : ""} />
      </div>
      <div className="test-answers">
        {kind === "worth4" ? (
          <ChoicePad choices={worthChoices} onAnswer={answer} disabled={blank} />
        ) : (
          <ResponsePad
            allowed={kind === "landolt" ? ALL : CARDINAL}
            noun={kind === "rds" ? "Square" : "Gap"}
            onAnswer={answer}
            disabled={blank || !stim}
            swipeTarget={stage}
          />
        )}
        <p className="muted test-hint">
          {kind === "worth4"
            ? "Count the dots you see right now. Take your time."
            : kind === "rds"
              ? "Where is the square that floats in front? Arrow keys, swipe or tap. No time limit."
              : kind === "balance"
                ? "Which way does the gap point? If you see two Cs, pick the clearer one."
                : "Which way does the gap point? Arrow keys (two at once for diagonals), swipe or tap. Guess if unsure."}
        </p>
      </div>
    </div>
  );
}
