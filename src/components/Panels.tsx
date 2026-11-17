"use client";
import { useEffect, useRef } from "react";
import { BOUNDS, SPEED_UP_EVERY_OPTIONS_MS, type Adaptation, type Change, type Eye, type Profile } from "@/game/adaptation";
import { COMPLEXITY_LABELS } from "@/game/pieces";
import { backgroundColor, boardColor, pieceColor, pieceTint, stackColor } from "@/game/render";
import { DEFAULT_PALETTE, rgbToHex, type Palette } from "@/game/palette";
import { TRIAL_DAYS, type TrialStatus } from "@/lib/trial";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const minutes = (ms: number) => `${ms / 60000} min`;
const eyeName = (e: Eye) => (e === "left" ? "left" : "right");

function Seg<T extends string>({ label, value, options, onChange, id }: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
  id: string;
}) {
  return (
    <div className="field" role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>
        {label}
      </span>
      <div className="seg">
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Slider({ id, label, value, min, max, step, display, onChange }: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="slider-row">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="slider-value" data-testid={`${id}-value`}>
          {display}
        </span>
      </div>
    </div>
  );
}

interface SetupProps {
  profile: Profile;
  palette: Palette;
  adaptive: boolean;
  onChange: (p: Profile) => void;
  onStart: () => void;
  onColors: () => void;
}

const SwatchIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3" y="3" width="8" height="8" fill="#e84a4a" />
    <rect x="13" y="3" width="8" height="8" fill="#4ae8e8" />
    <rect x="3" y="13" width="8" height="8" fill="#888" />
    <rect x="13" y="13" width="8" height="8" fill="#d0d0d0" />
  </svg>
);

export function SetupPanel({ profile, palette, adaptive, onChange, onStart, onColors }: SetupProps) {
  const set = (patch: Partial<Profile>) => onChange({ ...profile, ...patch });
  const tint = pieceTint(profile);

  return (
    <section className="panel" aria-labelledby="setup-title" data-testid="setup">
      <div className="panel-head">
        <h2 id="setup-title">New game</h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onColors} data-testid="open-colors">
          <SwatchIcon />
          Colours
        </button>
      </div>
      <p className="muted">
        {adaptive
          ? "Adaptive training is on: speed, piece mix and eye balance are set from your last game."
          : "Free play: choose your own speed, piece mix and eye balance."}
      </p>

      <Seg
        id="weak-label"
        label="Weaker eye"
        value={profile.weakEye}
        options={[
          ["left", "Left"],
          ["right", "Right"],
        ]}
        onChange={(weakEye) => set({ weakEye })}
      />
      <Seg
        id="red-label"
        label="Red lens is over"
        value={profile.redEye}
        options={[
          ["left", "Left eye"],
          ["right", "Right eye"],
        ]}
        onChange={(redEye) => set({ redEye })}
      />
      <div className="glasses-check" data-testid="glasses-check" style={{ background: boardColor({ palette }) }}>
        <span style={{ background: pieceColor({ ...profile, palette }) }} aria-hidden="true" />
        <span style={{ background: stackColor({ ...profile, palette }, 1) }} aria-hidden="true" />
        <p>
          Glasses check: with only your {eyeName(profile.weakEye)} eye open, the {tint.piece} square stays dark and the{" "}
          {tint.stack} square fades into the grey. If it is the other way round, switch “Red lens is over”.{" "}
          <button type="button" className="link-btn" onClick={onColors}>
            Adjust colours
          </button>
        </p>
      </div>

      {adaptive ? (
        <div className="stats" data-testid="adaptive-settings">
          <div className="stat">
            <span className="stat-label">Speed</span>
            <span className="stat-value">{profile.speed}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Pieces</span>
            <span className="stat-value">{COMPLEXITY_LABELS[profile.complexity]}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Eye balance</span>
            <span className="stat-value">{pct(profile.fellowContrast)}</span>
          </div>
        </div>
      ) : (
        <>
          <Slider
            id="speed"
            label="Speed"
            value={profile.speed}
            min={BOUNDS.speed.min}
            max={BOUNDS.speed.max}
            step={BOUNDS.speed.step}
            display={`Level ${profile.speed}`}
            onChange={(speed) => set({ speed })}
          />
          <Slider
            id="pieces"
            label="Piece mix"
            value={profile.complexity}
            min={BOUNDS.complexity.min}
            max={BOUNDS.complexity.max}
            step={BOUNDS.complexity.step}
            display={COMPLEXITY_LABELS[profile.complexity]}
            onChange={(complexity) => set({ complexity })}
          />
          <Slider
            id="balance"
            label="Eye balance (stronger eye's contrast)"
            value={profile.fellowContrast}
            min={BOUNDS.fellowContrast.min}
            max={BOUNDS.fellowContrast.max}
            step={BOUNDS.fellowContrast.step}
            display={pct(profile.fellowContrast)}
            onChange={(v) => set({ fellowContrast: Math.round(v * 100) / 100 })}
          />
        </>
      )}

      <Seg
        id="speedup-every-label"
        label="Speed up every"
        value={String(profile.speedUpEveryMs)}
        options={SPEED_UP_EVERY_OPTIONS_MS.map((ms) => [String(ms), minutes(ms)] as [string, string])}
        onChange={(v) => set({ speedUpEveryMs: Number(v) })}
      />
      <Seg
        id="speedup-step-label"
        label="Speed increase"
        value={String(profile.speedUpStep)}
        options={[1, 2, 3].map((n) => [String(n), n === 1 ? "+1 level" : `+${n} levels`] as [string, string])}
        onChange={(v) => set({ speedUpStep: Number(v) })}
      />

      <div className="start-row">
        <button type="button" className="btn btn-primary btn-block" onClick={onStart} data-testid="start">
          Start game
        </button>
      </div>
    </section>
  );
}

const cssToHex = (c: string) => rgbToHex(c.match(/\d+/g)!.slice(0, 3).map(Number) as [number, number, number]);

interface ColorProps {
  palette: Palette;
  profile: Profile;
  signedIn: boolean;
  onChange: (p: Palette) => void;
  onClose: () => void;
}

/**
 * Colour pickers for every game colour in a modal dialog, saved on this device and, when
 * signed in, to the account. Used before a game and (with the game paused) during one.
 */
export function ColorDialog({ palette, profile, signedIn, onChange, onClose }: ColorProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);
  const view = { ...profile, palette };
  const tint = pieceTint(profile);
  const rows: { key: keyof Palette; label: string; value: string; auto?: boolean }[] = [
    { key: "red", label: "Red lens", value: palette.red },
    { key: "cyan", label: "Cyan, green or blue lens", value: palette.cyan },
    { key: "background", label: "Background", value: cssToHex(backgroundColor(view)) },
    { key: "board", label: "Board", value: cssToHex(boardColor(view)) },
    { key: "piece", label: "Falling piece", value: cssToHex(pieceColor(view)), auto: palette.piece === null },
    { key: "stack", label: "Stack", value: cssToHex(stackColor(view, 1)), auto: palette.stack === null },
  ];
  const isDefault = JSON.stringify(palette) === JSON.stringify(DEFAULT_PALETTE);
  return (
    <dialog
      ref={ref}
      className="panel colors-panel"
      aria-labelledby="colors-title"
      data-testid="colors"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="panel-head">
        <h2 id="colors-title">Colours</h2>
        <button type="button" className="icon-btn" aria-label="Close colours" onClick={onClose}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div className="color-preview" style={{ background: boardColor(view) }} aria-hidden="true">
        <span style={{ background: pieceColor(view) }} />
        <span style={{ background: stackColor(view) }} />
      </div>
      <p className="muted">
        {signedIn ? "Saved to your account and this device." : "Saved on this device."} Falling piece and stack follow the{" "}
        {tint.piece} and {tint.stack} lens colours until you pick your own.
      </p>
      <div className="color-grid">
        {rows.map((r) => (
          <label key={r.key} className="color-row" htmlFor={`color-${r.key}`}>
            <input
              id={`color-${r.key}`}
              type="color"
              value={r.value}
              data-testid={`color-${r.key}`}
              onChange={(e) => onChange({ ...palette, [r.key]: e.target.value.toLowerCase() })}
            />
            <span>
              {r.label}
              {r.auto && <span className="color-auto"> (follows lens)</span>}
            </span>
          </label>
        ))}
      </div>
      <div className="actions" style={{ marginTop: 0 }}>
        <button type="button" className="btn btn-secondary" disabled={isDefault} onClick={() => onChange({ ...DEFAULT_PALETTE })} data-testid="colors-reset">
          Reset to defaults
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose} data-testid="colors-done">
          Done
        </button>
      </div>
    </dialog>
  );
}

const LABELS: Record<Change["key"], string> = { speed: "Speed", complexity: "Piece mix", fellowContrast: "Eye balance" };
const showValue = (c: Change["key"], v: number) =>
  c === "complexity" ? COMPLEXITY_LABELS[v] : c === "fellowContrast" ? pct(v) : `Level ${v}`;

const VERDICT_TITLE = { good: "Strong game", steady: "Steady game", tough: "Tough game" } as const;

interface ResultProps {
  adaptation: Adaptation;
  adaptive: boolean;
  signedIn: boolean;
  saveNote: string | null;
  onAgain: () => void;
  onSettings: () => void;
  onSignIn: () => void;
}

export function ResultPanel({ adaptation, adaptive, signedIn, saveNote, onAgain, onSettings, onSignIn }: ResultProps) {
  const { evaluation, next, changes } = adaptation;
  const last = next.history[next.history.length - 1];
  const moved = changes.filter((c) => c.from !== c.to);
  return (
    <section className="panel" aria-labelledby="result-title" data-testid="result">
      <h2 id="result-title" data-testid="verdict">
        {VERDICT_TITLE[evaluation.verdict]}
      </h2>
      <p className="muted">
        The stack reached the top. Line rate {evaluation.linesPerMinute} per
        minute (target {evaluation.targetLinesPerMinute}).
      </p>
      <div className="stats">
        <div className="stat">
          <span className="stat-label">Score</span>
          <span className="stat-value" data-testid="final-score">{last?.score ?? 0}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Lines</span>
          <span className="stat-value">{last?.lines ?? 0}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Best</span>
          <span className="stat-value">{next.bestScore}</span>
        </div>
      </div>

      {adaptive ? (
        <>
          <h3 style={{ marginTop: 20 }}>Next game</h3>
          {moved.length === 0 && changes.every((c) => !c.atBound) ? (
            <p className="muted" data-testid="changes-none">Settings hold for the next game.</p>
          ) : (
            <ul className="change-list" data-testid="changes">
              {changes
                .filter((c) => c.from !== c.to || c.atBound)
                .map((c) => (
                  <li key={c.key}>
                    <span>{LABELS[c.key]}</span>
                    {c.from !== c.to ? (
                      <b>
                        {showValue(c.key, c.from)} → {showValue(c.key, c.to)}
                      </b>
                    ) : (
                      <b>stays at {showValue(c.key, c.to)} (limit)</b>
                    )}
                  </li>
                ))}
            </ul>
          )}
        </>
      ) : !signedIn ? (
        <p className="notice">
          Want the next game to adjust itself?{" "}
          <button type="button" className="btn btn-quiet" style={{ padding: 0, minHeight: 0, color: "var(--accent)" }} onClick={onSignIn}>
            Sign in for {TRIAL_DAYS} days of adaptive training, free
          </button>
        </p>
      ) : null}
      {saveNote && (
        <p className="notice" data-testid="save-note">
          {saveNote}
        </p>
      )}

      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onAgain} data-testid="again">
          New game
        </button>
        <button type="button" className="btn btn-secondary" onClick={onSettings}>
          Change settings
        </button>
      </div>
    </section>
  );
}

interface PaywallProps {
  profile: Profile;
  trial: TrialStatus;
  onFreePlay: () => void;
}

export function Paywall({ profile, trial, onFreePlay }: PaywallProps) {
  const ended = new Date(trial.endsAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  return (
    <section className="panel" aria-labelledby="paywall-title" data-testid="paywall">
      <span className="badge warn">Trial ended {ended}</span>
      <h2 id="paywall-title" style={{ marginTop: 12 }}>
        Keep your training adapting
      </h2>
      <p className="muted">
        Your {TRIAL_DAYS}-day free trial of adaptive training is over. Your progress is safe in your account.
      </p>
      <div className="stats">
        <div className="stat">
          <span className="stat-label">Games</span>
          <span className="stat-value" data-testid="paywall-games">{profile.gamesPlayed}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Best</span>
          <span className="stat-value">{profile.bestScore}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Speed</span>
          <span className="stat-value">{profile.speed}</span>
        </div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h3>Adaptive training plan</h3>
        <ul style={{ margin: "8px 0 0", paddingLeft: 20, color: "var(--ink-2)" }}>
          <li>Every game tunes speed, piece mix and eye balance</li>
          <li>Progress saved to your account, on any device</li>
        </ul>
        <p className="notice">Plans are not on sale yet. Nothing has been charged.</p>
        <div className="actions">
          <button type="button" className="btn btn-primary" disabled aria-describedby="paywall-title" data-testid="subscribe">
            Subscribe (not available yet)
          </button>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={onFreePlay} data-testid="free-play">
          Keep playing free
        </button>
      </div>
    </section>
  );
}
