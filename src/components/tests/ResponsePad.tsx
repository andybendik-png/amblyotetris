"use client";
import { useEffect, useRef } from "react";
import { CANT } from "@/vision/procedures";

/** Orientation codes: 0 right, then counter-clockwise in 45° steps (2 up, 4 left, 6 down). */
const GRID: (number | "cant")[] = [3, 2, 1, 4, "cant", 0, 5, 6, 7];
const ARROW = ["→", "↗", "↑", "↖", "←", "↙", "↓", "↘"];
const DIR = ["right", "up-right", "up", "up-left", "left", "down-left", "down", "down-right"];

const KEY_DIR: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowLeft: [-1, 0], ArrowDown: [0, -1] };
/** Numeric keypad layout (with or without Num Lock). */
const KEY_ORIENT: Record<string, number> = {
  "6": 0, "9": 1, "8": 2, "7": 3, "4": 4, "1": 5, "2": 6, "3": 7,
  PageUp: 1, Home: 3, End: 5, PageDown: 7,
};
const vecToOrientation = (x: number, y: number) => ((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8;

interface Props {
  /** Allowed orientation codes (all 8, or the 4 cardinals). */
  allowed: number[];
  noun: string;
  onAnswer(answer: string): void;
  disabled?: boolean;
  /** Element that accepts swipes. */
  swipeTarget: React.RefObject<HTMLElement | null>;
}

export function ResponsePad({ allowed, noun, onAnswer, disabled, swipeTarget }: Props) {
  const answer = useRef(onAnswer);
  answer.current = onAnswer;
  const live = useRef(!disabled);
  live.current = !disabled;
  const diagonals = allowed.length === 8;

  // Keyboard: arrows (two arrows pressed together = diagonal), numeric keypad, Space = can't see.
  useEffect(() => {
    let held: [number, number] = [0, 0];
    let timer: number | undefined;
    const flush = () => {
      timer = undefined;
      const [x, y] = held;
      held = [0, 0];
      if (!x && !y) return;
      const o = vecToOrientation(x, y);
      if (allowed.includes(o) && live.current) answer.current(String(o));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === " " || e.key === "5" || e.key === "0" || e.key === "Clear") {
        e.preventDefault();
        if (live.current) answer.current(CANT);
        return;
      }
      if (e.key in KEY_ORIENT) {
        const o = KEY_ORIENT[e.key];
        e.preventDefault();
        if (allowed.includes(o) && live.current) answer.current(String(o));
        return;
      }
      const d = KEY_DIR[e.key];
      if (!d) return;
      e.preventDefault();
      if (e.repeat) return;
      held = [Math.sign(held[0] + d[0]), Math.sign(held[1] + d[1])];
      if (!diagonals) return flush();
      window.clearTimeout(timer);
      timer = window.setTimeout(flush, 120);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [allowed, diagonals]);

  // Swipe on the stimulus, snapped to the nearest allowed direction.
  useEffect(() => {
    const el = swipeTarget.current;
    if (!el) return;
    let start: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => (start = { x: e.clientX, y: e.clientY });
    const up = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = start.y - e.clientY;
      start = null;
      if (Math.hypot(dx, dy) < 30 || !live.current) return;
      const a = Math.atan2(dy, dx);
      const best = allowed.reduce((b, o) => {
        const diff = (o2: number) => Math.abs(Math.atan2(Math.sin(a - (o2 * Math.PI) / 4), Math.cos(a - (o2 * Math.PI) / 4)));
        return diff(o) < diff(b) ? o : b;
      }, allowed[0]);
      answer.current(String(best));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
    };
  }, [allowed, swipeTarget]);

  return (
    <div className="pad" role="group" aria-label={`Where is the ${noun}?`}>
      {GRID.map((g) =>
        g === "cant" ? (
          <button key="cant" type="button" className="pad-cant" disabled={disabled} onClick={() => onAnswer(CANT)} data-testid="answer-cant">
            I can&apos;t see it
          </button>
        ) : allowed.includes(g) ? (
          <button key={g} type="button" disabled={disabled} onClick={() => onAnswer(String(g))} aria-label={`${noun} ${DIR[g]}`} data-testid={`answer-${g}`}>
            {ARROW[g]}
          </button>
        ) : (
          <span key={g} aria-hidden="true" />
        ),
      )}
    </div>
  );
}

/** Buttons for answers that are not directions (Worth dot counts), in a shuffled order. */
export function ChoicePad({ choices, onAnswer, disabled }: { choices: { value: string; label: string }[]; onAnswer(a: string): void; disabled?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled) return;
      if (choices.some((c) => c.value === e.key)) onAnswer(e.key);
      else if (e.key === " ") {
        e.preventDefault();
        onAnswer(CANT);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choices, onAnswer, disabled]);
  return (
    <div className="choice-pad" role="group" aria-label="How many dots do you see?">
      {choices.map((c) => (
        <button key={c.value} type="button" className="btn btn-secondary" disabled={disabled} onClick={() => onAnswer(c.value)} data-testid={`answer-${c.value}`}>
          {c.label}
        </button>
      ))}
      <button type="button" className="btn btn-quiet" disabled={disabled} onClick={() => onAnswer(CANT)} data-testid="answer-cant">
        I can&apos;t tell
      </button>
    </div>
  );
}
