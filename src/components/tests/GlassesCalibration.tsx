"use client";
import { useState } from "react";
import type { Palette } from "@/game/palette";
import { inkFromStrength, strengthFromInk } from "@/vision/settings";
import type { GlassesCalibration } from "@/vision/types";

interface Props {
  palette: Palette;
  redEye: "left" | "right";
  onSave(g: GlassesCalibration): void;
  onCancel?: () => void;
}

const other = (e: "left" | "right") => (e === "left" ? "right" : "left");

/**
 * Each lens ink is turned down until the eye behind the *other* lens can no longer see it,
 * so each eye sees only its own image (the standard anaglyph crosstalk check).
 */
export function GlassesCalibrationPanel({ palette, redEye: initialRedEye, onSave, onCancel }: Props) {
  const [redEye, setRedEye] = useState(initialRedEye);
  const [red, setRed] = useState(strengthFromInk("red", palette.red, palette.board));
  const [cyan, setCyan] = useState(strengthFromInk("cyan", palette.cyan, palette.board));
  const redInk = inkFromStrength("red", red, palette.board);
  const cyanInk = inkFromStrength("cyan", cyan, palette.board);
  const cyanEye = other(redEye);

  const patch = (ink: string, testId: string) => (
    <div className="lens-patch" style={{ background: palette.board }} data-testid={testId}>
      <span style={{ background: ink }} />
      <span style={{ background: ink }} />
      <span style={{ background: ink }} />
    </div>
  );

  return (
    <section className="panel" aria-labelledby="glasses-title" data-testid="glasses-calibration">
      <h2 id="glasses-title">Glasses</h2>
      <p className="muted">Put the red/cyan glasses on. These colours are also used by the game.</p>

      <div className="field">
        <span className="field-label">Red lens is in front of</span>
        <div className="seg" role="group" aria-label="Eye with the red lens">
          {(["left", "right"] as const).map((e) => (
            <button key={e} type="button" aria-pressed={redEye === e} onClick={() => setRedEye(e)} data-testid={`red-eye-${e}`}>
              {e === "left" ? "Left eye" : "Right eye"}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">1. Close your {cyanEye} eye</span>
        <p className="muted">
          Looking only through the red lens, move the slider left until the red squares disappear, then a little further.
        </p>
        {patch(redInk, "patch-red")}
        <div className="slider-row">
          <input type="range" min={0.2} max={1} step={0.01} value={red} onChange={(e) => setRed(Number(e.target.value))} aria-label="Red strength" data-testid="red-strength" />
          <span className="slider-value">{Math.round(red * 100)} %</span>
        </div>
      </div>

      <div className="field">
        <span className="field-label">2. Close your {redEye} eye</span>
        <p className="muted">Looking only through the cyan lens, do the same with the cyan squares.</p>
        {patch(cyanInk, "patch-cyan")}
        <div className="slider-row">
          <input type="range" min={0.2} max={1} step={0.01} value={cyan} onChange={(e) => setCyan(Number(e.target.value))} aria-label="Cyan strength" data-testid="cyan-strength" />
          <span className="slider-value">{Math.round(cyan * 100)} %</span>
        </div>
      </div>

      <p className="notice">
        With both eyes open, each eye should now see only one set of squares: the {redEye} eye the cyan ones, the {cyanEye} eye the red ones.
      </p>

      <div className="actions">
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={() => onSave({ red: redInk, cyan: cyanInk, redEye })} data-testid="glasses-save">
          Save
        </button>
      </div>
    </section>
  );
}
