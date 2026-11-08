"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Game, type GameSnapshot } from "@/game/engine";
import type { GameResult, Profile } from "@/game/adaptation";
import { drawBoard, drawPreview, type ViewOptions } from "@/game/render";

interface Props {
  profile: Profile;
  onEnd: (result: GameResult) => void;
  onQuit: () => void;
}

interface Hud {
  score: number;
  lines: number;
  level: number;
  leftMs: number;
  paused: boolean;
}

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

type Action = "left" | "right" | "down" | "rotate" | "rotateBack" | "drop";

export function GameBoard({ profile, onEnd, onQuit }: Props) {
  const boardRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const endedRef = useRef(false);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const [hud, setHud] = useState<Hud>({ score: 0, lines: 0, level: profile.speed, leftMs: 0, paused: false });

  const view: ViewOptions = {
    mode: profile.mode,
    weakEye: profile.weakEye,
    redEye: profile.redEye,
    fellowContrast: profile.fellowContrast,
  };
  const viewRef = useRef(view);
  viewRef.current = view;

  if (!gameRef.current) {
    gameRef.current = new Game({ startLevel: profile.speed, complexity: profile.complexity });
  }

  const act = useCallback((a: Action) => {
    const g = gameRef.current;
    if (!g || g.status !== "playing") return;
    if (a === "left") g.moveLeft();
    else if (a === "right") g.moveRight();
    else if (a === "down") g.softDrop();
    else if (a === "rotate") g.rotate(1);
    else if (a === "rotateBack") g.rotate(-1);
    else g.hardDrop();
  }, []);

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    if (g.status === "playing") g.pause();
    else if (g.status === "paused") g.resume();
  }, []);

  // Main loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let drawn = -1;
    let hudAt = 0;
    const frame = (t: number) => {
      const g = gameRef.current!;
      const dt = Math.min(100, t - last);
      last = t;
      g.tick(dt);
      const s: GameSnapshot | null = g.version !== drawn ? g.snapshot() : null;
      if (s && boardRef.current && previewRef.current) {
        drawBoard(boardRef.current, s, viewRef.current);
        drawPreview(previewRef.current, s.queue, viewRef.current, 2);
        drawn = g.version;
      }
      if (t - hudAt > 200 || s) {
        hudAt = t;
        setHud({
          score: g.score,
          lines: g.lines,
          level: g.level,
          leftMs: g.config.roundMs - g.elapsedMs,
          paused: g.status === "paused",
        });
      }
      if (g.status === "over") {
        if (!endedRef.current) {
          endedRef.current = true;
          onEndRef.current({
            mode: viewRef.current.mode,
            speed: g.config.startLevel,
            complexity: g.config.complexity,
            fellowContrast: viewRef.current.fellowContrast,
            score: g.score,
            lines: g.lines,
            elapsedMs: g.elapsedMs,
            roundMs: g.config.roundMs,
            toppedOut: g.endReason === "topout",
          });
        }
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const redraw = () => {
      drawn = -1;
    };
    window.addEventListener("resize", redraw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", redraw);
    };
  }, []);

  // Keyboard
  useEffect(() => {
    const map: Record<string, Action> = {
      ArrowLeft: "left",
      ArrowRight: "right",
      ArrowDown: "down",
      ArrowUp: "rotate",
      KeyX: "rotate",
      KeyZ: "rotateBack",
      Space: "drop",
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyP" || e.code === "Escape") {
        e.preventDefault();
        if (!e.repeat) togglePause();
        return;
      }
      const a = map[e.code];
      if (!a) return;
      e.preventDefault();
      if (e.repeat && (a === "rotate" || a === "rotateBack" || a === "drop")) return;
      act(a);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, togglePause]);

  // Pause when the tab is hidden.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) gameRef.current?.pause();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Touch buttons: hold to repeat for movement.
  const holdTimer = useRef<number | null>(null);
  const stopHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };
  useEffect(() => stopHold, []);
  const press = (a: Action) => (e: React.PointerEvent) => {
    e.preventDefault();
    act(a);
    stopHold();
    if (a === "left" || a === "right" || a === "down") {
      const repeat = (delay: number) => {
        holdTimer.current = window.setTimeout(() => {
          act(a);
          repeat(60);
        }, delay);
      };
      repeat(170);
    }
  };

  const dark = profile.mode === "dichoptic";
  const touch: [Action, string, string][] = [
    ["left", "◀", "Move left"],
    ["rotate", "↻", "Rotate"],
    ["right", "▶", "Move right"],
    ["down", "▼", "Soft drop"],
    ["drop", "⤓", "Hard drop"],
  ];

  return (
    <div className={`game${dark ? " dark" : ""}`} data-testid="game">
      <div className="game-bar">
        <button type="button" className="btn btn-secondary" onClick={togglePause} data-testid="pause">
          {hud.paused ? "Resume" : "Pause"}
        </button>
        {hud.paused && <span className="paused-note">Paused</span>}
        <button type="button" className="btn btn-secondary" onClick={onQuit}>
          Quit round
        </button>
      </div>
      <div className="game-layout">
        <canvas ref={boardRef} className="board-canvas" aria-label="Game board" role="img" data-testid="board" />
        <div className="side" aria-live="off">
          <div className="hud-item">
            <span className="hud-label">Time</span>
            <span className="hud-value" data-testid="time">{fmt(hud.leftMs)}</span>
          </div>
          <div className="hud-item">
            <span className="hud-label">Score</span>
            <span className="hud-value" data-testid="score">{hud.score}</span>
          </div>
          <div className="hud-item">
            <span className="hud-label">Lines</span>
            <span className="hud-value">{hud.lines}</span>
          </div>
          <div className="hud-item">
            <span className="hud-label">Level</span>
            <span className="hud-value">{hud.level}</span>
          </div>
          <div className="hud-item">
            <span className="hud-label">Next</span>
            <canvas ref={previewRef} className="preview-canvas" aria-label="Next pieces" role="img" />
          </div>
        </div>
      </div>
      <div className="touch-pad">
        {touch.map(([a, glyph, label]) => (
          <button
            key={a}
            type="button"
            aria-label={label}
            onPointerDown={press(a)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onContextMenu={(e) => e.preventDefault()}
          >
            {glyph}
          </button>
        ))}
      </div>
      <p className="keys-hint">← → move · ↑ or X rotate · Z rotate back · ↓ soft drop · Space hard drop · P pause</p>
    </div>
  );
}
