"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Game } from "@/game/engine";
import type { GameResult, Profile } from "@/game/adaptation";
import { backgroundColor, boardColor, CLEAR_FLASH_MS, drawBoard, drawNext, type ViewOptions } from "@/game/render";
import type { Palette } from "@/game/palette";
import { ColorDialog } from "./Panels";

interface Props {
  profile: Profile;
  palette: Palette;
  signedIn: boolean;
  onPaletteChange: (p: Palette) => void;
  onEnd: (result: GameResult) => void;
  onQuit: () => void;
}

interface Hud {
  score: number;
  elapsedMs: number;
  level: number;
  paused: boolean;
}

/** Delayed auto shift and auto repeat for held left/right, and the soft-drop repeat rate. */
const DAS_MS = 170;
const ARR_MS = 33;
const SOFT_MS = 33;

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

type Hold = "left" | "right" | "soft";
type Tap = "cw" | "ccw" | "hard";

const HOLD_KEYS: Record<string, Hold> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowDown: "soft",
  KeyS: "soft",
};
const TAP_KEYS: Record<string, Tap> = { ArrowUp: "cw", KeyW: "cw", KeyX: "cw", KeyZ: "ccw", Space: "hard" };

const Icon = ({ d }: { d: string[] }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p) => (
      <path key={p} d={p} />
    ))}
  </svg>
);

const TOUCH: { label: string; d: string[]; hold?: Hold; tap?: Tap }[] = [
  { label: "Move left", d: ["m15 18-6-6 6-6"], hold: "left" },
  { label: "Move right", d: ["m9 18 6-6-6-6"], hold: "right" },
  { label: "Rotate", d: ["M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8", "M21 3v5h-5"], tap: "cw" },
  { label: "Soft drop", d: ["m6 9 6 6 6-6"], hold: "soft" },
  { label: "Hard drop", d: ["m7 6 5 5 5-5", "m7 13 5 5 5-5"], tap: "hard" },
];

export function GameBoard({ profile, palette, signedIn, onPaletteChange, onEnd, onQuit }: Props) {
  const boardRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const [colorsOpen, setColorsOpen] = useState(false);
  const colorsOpenRef = useRef(false);
  colorsOpenRef.current = colorsOpen;
  /** Set when colours change so the next frame redraws even if the game state did not. */
  const dirty = useRef(false);
  const gameRef = useRef<Game | null>(null);
  const endedRef = useRef(false);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const [hud, setHud] = useState<Hud>({ score: 0, elapsedMs: 0, level: profile.speed, paused: false });
  const [held, setHeld] = useState<Hold | null>(null);

  const view: ViewOptions = { weakEye: profile.weakEye, redEye: profile.redEye, fellowContrast: profile.fellowContrast, palette };
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    dirty.current = true;
  }, [palette]);

  if (!gameRef.current) {
    gameRef.current = new Game({
      startLevel: profile.speed,
      complexity: profile.complexity,
      speedUpEveryMs: profile.speedUpEveryMs,
      speedUpStep: profile.speedUpStep,
    });
  }

  // Held inputs from keyboard (by key code) and touch buttons, plus the repeat clocks.
  const keysDown = useRef(new Set<string>());
  const touchDown = useRef(new Set<Hold>());
  const das = useRef({ dir: 0, t: 0, soft: false, softT: 0 });

  const isHeld = (h: Hold) =>
    touchDown.current.has(h) || [...keysDown.current].some((code) => HOLD_KEYS[code] === h);

  /** Apply newly pressed holds at once; the frame loop handles the repeats. */
  const syncHolds = useCallback(() => {
    const g = gameRef.current!;
    const left = isHeld("left");
    const right = isHeld("right");
    const dir = left === right ? 0 : left ? -1 : 1;
    const d = das.current;
    if (dir !== d.dir) {
      d.dir = dir;
      d.t = DAS_MS;
      if (dir < 0) g.moveLeft();
      else if (dir > 0) g.moveRight();
    }
    const soft = isHeld("soft");
    if (soft && !d.soft) {
      d.softT = SOFT_MS;
      g.softDrop();
    }
    d.soft = soft;
  }, []);

  const tap = useCallback((t: Tap) => {
    const g = gameRef.current!;
    if (t === "cw") g.rotate(1);
    else if (t === "ccw") g.rotate(-1);
    else g.hardDrop();
  }, []);

  const togglePause = useCallback(() => {
    const g = gameRef.current!;
    if (g.status === "playing") g.pause();
    else if (g.status === "paused") g.resume();
  }, []);

  const releaseAll = useCallback(() => {
    keysDown.current.clear();
    touchDown.current.clear();
    setHeld(null);
    syncHolds();
  }, [syncHolds]);

  // Main loop: repeats, gravity, drawing.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let drawn = -1;
    let flashing = false;
    let hudAt = 0;
    let hudVersion = -1;
    const frame = (t: number) => {
      const g = gameRef.current!;
      const dt = Math.min(100, t - last);
      last = t;
      const d = das.current;
      if (g.status === "playing") {
        if (d.dir !== 0) {
          d.t -= dt;
          while (d.t <= 0) {
            if (!(d.dir < 0 ? g.moveLeft() : g.moveRight())) {
              d.t = 0;
              break;
            }
            d.t += ARR_MS;
          }
        }
        if (d.soft) {
          d.softT -= dt;
          while (d.softT <= 0) {
            if (!g.softDrop()) {
              d.softT = 0;
              break;
            }
            d.softT += SOFT_MS;
          }
        }
      }
      g.tick(dt);
      const clear = g.lastClear;
      const flashNow = !!clear && g.elapsedMs - clear.atMs < CLEAR_FLASH_MS;
      if (boardRef.current && (g.version !== drawn || flashNow || flashing || dirty.current)) {
        drawBoard(boardRef.current, g.snapshot(), viewRef.current, clear);
        if (nextRef.current) drawNext(nextRef.current, g.queue[0], viewRef.current);
        drawn = g.version;
        flashing = flashNow;
        dirty.current = false;
      }
      if (t - hudAt > 200 || g.version !== hudVersion) {
        hudAt = t;
        hudVersion = g.version;
        setHud({ score: g.score, elapsedMs: g.elapsedMs, level: g.level, paused: g.status === "paused" });
      }
      if (g.status === "over") {
        setHud({ score: g.score, elapsedMs: g.elapsedMs, level: g.level, paused: false });
        if (!endedRef.current) {
          endedRef.current = true;
          onEndRef.current({
            speed: g.config.startLevel,
            complexity: g.config.complexity,
            fellowContrast: viewRef.current.fellowContrast,
            score: g.score,
            lines: g.lines,
            elapsedMs: g.elapsedMs,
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

  // Keyboard: arrows or WASD, Up/W/X rotate, Z rotate back, Space hard drop, P/Esc pause.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (colorsOpenRef.current) return; // the colour dialog has the keyboard
      if (e.code === "KeyP" || e.code === "Escape") {
        e.preventDefault();
        if (!e.repeat) togglePause();
        return;
      }
      const hold = HOLD_KEYS[e.code];
      const t = TAP_KEYS[e.code];
      if (!hold && !t) return;
      e.preventDefault();
      if (e.repeat) return;
      if (hold) {
        keysDown.current.add(e.code);
        syncHolds();
      } else tap(t);
    };
    const up = (e: KeyboardEvent) => {
      if (keysDown.current.delete(e.code)) syncHolds();
    };
    const hidden = () => {
      if (document.hidden) {
        releaseAll();
        gameRef.current?.pause();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [syncHolds, tap, togglePause, releaseAll]);

  const resumeAfterColors = useRef(false);
  const openColors = () => {
    const g = gameRef.current!;
    releaseAll();
    resumeAfterColors.current = g.status === "playing";
    g.pause();
    setColorsOpen(true);
  };
  const closeColors = () => {
    setColorsOpen(false);
    if (resumeAfterColors.current) gameRef.current?.resume();
  };

  const pressTouch = (b: (typeof TOUCH)[number]) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (b.tap) {
      tap(b.tap);
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    touchDown.current.add(b.hold!);
    setHeld(b.hold!);
    syncHolds();
  };
  const releaseTouch = (b: (typeof TOUCH)[number]) => () => {
    if (!b.hold || !touchDown.current.delete(b.hold)) return;
    setHeld(null);
    syncHolds();
  };

  return (
    <main className="stage" style={{ background: backgroundColor(view) }} data-testid="game">
      <h1 className="sr-only">Amblyotetris</h1>
      <section className="stage-side" aria-label="Score and controls">
        <p className="stage-score">
          <span className="stage-score-label">Score</span> <span data-testid="score">{hud.score}</span>
        </p>
        <div className="stage-actions">
          <button type="button" className="stage-btn" aria-pressed={hud.paused} onClick={togglePause} data-testid="pause">
            {hud.paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="stage-btn" onClick={openColors} data-testid="game-colors">
            Colours
          </button>
          <button type="button" className="stage-btn" onClick={onQuit}>
            Quit
          </button>
          <span className="stage-ticker" aria-label="Time played" data-testid="time">
            {fmt(hud.elapsedMs)}
          </span>
          <span className="stage-ticker" aria-label="Level" data-testid="level">
            Level {hud.level}
          </span>
        </div>
        <p className="stage-keys">← → or A D move · ↑ W X rotate · Z rotate back · ↓ S soft drop · Space hard drop · P pause</p>
      </section>
      <div className="stage-next" style={{ background: boardColor(view) }}>
        <span className="sr-only">Next piece</span>
        <canvas ref={nextRef} aria-hidden="true" data-testid="next" />
      </div>
      <div className="stage-play">
        <div className="stage-well">
          <canvas ref={boardRef} aria-label="Playfield" role="img" data-testid="board" />
        </div>
      </div>
      <div className="stage-touch" aria-label="Touch controls">
        {TOUCH.map((b) => (
          <button
            key={b.label}
            type="button"
            aria-label={b.label}
            data-held={b.hold !== undefined && held === b.hold}
            onPointerDown={pressTouch(b)}
            onPointerUp={releaseTouch(b)}
            onPointerCancel={releaseTouch(b)}
            onLostPointerCapture={releaseTouch(b)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <Icon d={b.d} />
          </button>
        ))}
      </div>
      {colorsOpen && (
        <ColorDialog palette={palette} profile={profile} signedIn={signedIn} onChange={onPaletteChange} onClose={closeColors} />
      )}
    </main>
  );
}
