"use client";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_DISTANCE_CM } from "@/vision/session";
import { DEVICE_TYPES, type DeviceCalibration, type DeviceType } from "@/vision/types";
import { arcminToPx, cssPxPerMmFromDiagonal } from "@/vision/units";

const DEVICE_LABEL: Record<DeviceType, string> = { phone: "Phone", tablet: "Tablet", laptop: "Laptop", desktop: "Desktop" };
const DISTANCES_CM = [30, 40, 50, 60, 80, 100];
/** Below this, the logMAR 0.0 Landolt C (5 arcmin) is too few pixels to draw faithfully. */
export const MIN_SYMBOL_PX = 5;

function guessDevice(): DeviceType {
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const short = Math.min(window.screen.width, window.screen.height);
  if (coarse) return short < 600 ? "phone" : "tablet";
  return "laptop";
}

interface Props {
  current: DeviceCalibration | null;
  onSave(d: DeviceCalibration): void;
  onCancel?: () => void;
}

export function DeviceCalibrationPanel({ current, onSave, onCancel }: Props) {
  const [deviceType, setDeviceType] = useState<DeviceType>(current?.deviceType ?? "laptop");
  const [diagonal, setDiagonal] = useState(current?.diagonalInches ? String(current.diagonalInches) : "");
  const [distanceCm, setDistanceCm] = useState(current ? Math.round(current.distanceMm / 10) : 50);
  const [screenCss, setScreenCss] = useState<{ w: number; h: number; dpr: number } | null>(null);
  const [touchedDistance, setTouchedDistance] = useState(!!current);

  useEffect(() => {
    setScreenCss({ w: window.screen.width, h: window.screen.height, dpr: window.devicePixelRatio || 1 });
    if (!current) {
      const t = guessDevice();
      setDeviceType(t);
      setDistanceCm(DEFAULT_DISTANCE_CM[t]);
    }
  }, [current]);

  const diag = parseFloat(diagonal.replace(",", "."));
  const cssPxPerMm = useMemo(() => {
    if (!screenCss) return null;
    return diag >= 3 && diag <= 100 ? cssPxPerMmFromDiagonal(diag, screenCss.w, screenCss.h) : null;
  }, [screenCss, diag]);

  const distanceMm = distanceCm * 10;
  const geometry = cssPxPerMm && screenCss ? { cssPxPerMm, dpr: screenCss.dpr, distanceMm } : null;
  const symbolPx = geometry ? arcminToPx(5, geometry) : null;
  const neededCm = symbolPx && symbolPx < MIN_SYMBOL_PX ? Math.ceil((distanceCm * MIN_SYMBOL_PX) / symbolPx / 10) * 10 : null;
  const valid = !!geometry && distanceCm >= 25 && distanceCm <= 600;

  const pickType = (t: DeviceType) => {
    setDeviceType(t);
    if (!touchedDistance) setDistanceCm(DEFAULT_DISTANCE_CM[t]);
  };

  const save = () => {
    if (!geometry || !screenCss) return;
    onSave({
      v: 1,
      deviceType,
      cssPxPerMm: Math.round(geometry.cssPxPerMm * 10000) / 10000,
      dpr: screenCss.dpr,
      distanceMm,
      method: "diagonal",
      diagonalInches: diag,
      calibratedAt: new Date().toISOString(),
    });
  };

  return (
    <section className="panel" aria-labelledby="cal-title" data-testid="device-calibration">
      <h2 id="cal-title">Screen and distance</h2>
      <p className="muted">Needed once per device, so symbols are drawn at their true size. Keep the browser zoom as it is during the tests.</p>

      <div className="field">
        <span className="field-label">This device</span>
        <div className="seg" role="group" aria-label="Device type">
          {DEVICE_TYPES.map((t) => (
            <button key={t} type="button" aria-pressed={deviceType === t} onClick={() => pickType(t)}>
              {DEVICE_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="cal-diagonal">
          Screen size (diagonal, inches)
        </label>
        <input
          id="cal-diagonal"
          className="input"
          inputMode="decimal"
          placeholder="e.g. 13.3"
          value={diagonal}
          onChange={(e) => setDiagonal(e.target.value)}
          data-testid="cal-diagonal"
        />
        <p className="muted">
          The size from the device&apos;s specifications, for the screen this page is on.
          {screenCss && ` Screen detected: ${Math.round(screenCss.w * screenCss.dpr)} × ${Math.round(screenCss.h * screenCss.dpr)} pixels.`}
        </p>
      </div>

      <div className="field">
        <span className="field-label">Viewing distance (eyes to screen)</span>
        <div className="seg" role="group" aria-label="Viewing distance">
          {DISTANCES_CM.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={distanceCm === d}
              onClick={() => {
                setDistanceCm(d);
                setTouchedDistance(true);
              }}
            >
              {d} cm
            </button>
          ))}
        </div>
        <div className="slider-row" style={{ marginTop: 10 }}>
          <input
            type="range"
            min={25}
            max={300}
            step={5}
            value={distanceCm}
            onChange={(e) => {
              setDistanceCm(Number(e.target.value));
              setTouchedDistance(true);
            }}
            aria-label="Viewing distance in centimetres"
            data-testid="cal-distance"
          />
          <span className="slider-value">{distanceCm} cm</span>
        </div>
        <p className="muted">Use the same distance every time. A forearm (elbow to fingertips) is about 45 cm.</p>
      </div>

      {geometry && screenCss && (
        <p className="notice" data-testid="cal-summary">
          Screen about {((screenCss.w / geometry.cssPxPerMm) / 10).toFixed(1)} × {((screenCss.h / geometry.cssPxPerMm) / 10).toFixed(1)} cm. A normal-vision (logMAR 0.0)
          symbol is {symbolPx!.toFixed(1)} pixels wide at {distanceCm} cm.
        </p>
      )}
      {neededCm && (
        <p className="error" role="alert" data-testid="cal-warning">
          That is under {MIN_SYMBOL_PX} pixels, so the smallest sizes cannot be drawn accurately. Sit at {neededCm} cm or further, or use a screen with a higher
          resolution.
        </p>
      )}

      <div className="actions">
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="button" className="btn btn-primary" disabled={!valid} onClick={save} data-testid="cal-save">
          Save
        </button>
      </div>
    </section>
  );
}
