"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadProfile, saveProfile } from "@/game/storage";
import { acuityProcedure, balanceProcedure, contrastProcedure, stereoProcedure, worthProcedure, type Procedure } from "@/vision/procedures";
import { loadDevice, saveDevice } from "@/vision/records";
import { acuityRange, buildResult, contrastLogmar, EYE_LABEL, formatFloor, formatResult, geometryOf, stereoRunToArcsec } from "@/vision/session";
import { addPending, loadGlasses, saveGlasses, type GlassesRecord } from "@/vision/settings";
import { minWeber } from "@/vision/draw";
import { TEST_IDS, TEST_INFO, type DeviceCalibration, type RunRecord, type StoredResult, type TestEye, type TestId, type TestMode } from "@/vision/types";
import { arcminToPx } from "@/vision/units";
import { SiteHeader } from "../SiteHeader";
import { DeviceCalibrationPanel, MIN_SYMBOL_PX } from "./DeviceCalibration";
import { GlassesCalibrationPanel } from "./GlassesCalibration";
import { TestRunner } from "./TestRunner";
import { useEyeTestStore } from "./useEyeTestStore";

type Side = "left" | "right";
type EyeChoice = "both" | Side;

interface Plan {
  test: TestId;
  mode: TestMode;
  weakEye: Side;
  /** One entry per run, in order. */
  steps: { eye: TestEye; run: number; runs: number }[];
}

type View =
  | { kind: "home" }
  | { kind: "device"; next?: TestId }
  | { kind: "glasses"; next?: TestId }
  | { kind: "intro"; test: TestId }
  | { kind: "cover"; plan: Plan; step: number }
  | { kind: "run"; plan: Plan; step: number }
  | { kind: "done"; results: StoredResult[]; where: "account" | "device" };

const DEVICE_LABEL = { phone: "Phone", tablet: "Tablet", laptop: "Laptop", desktop: "Desktop" } as const;

const ABOUT: Record<TestId, { what: string; method: string }> = {
  acuity: {
    what: "The smallest ring gap (Landolt C) you can see, one eye at a time.",
    method: "Landolt C in 8 directions with the Best PEST staircase, as in FrACT; 24 answers per run.",
  },
  contrast: {
    what: "The faintest grey ring you can see, one eye at a time.",
    method: "Large Landolt C (2.8°) with Best PEST on contrast, as in FrACT; 24 answers per run.",
  },
  stereo: {
    what: "The smallest depth difference you can see, with the red/cyan glasses.",
    method: "Random-dot stereogram with a 2-down/1-up staircase in whole screen pixels.",
  },
  worth4: {
    what: "Whether both eyes work together, or one switches off, with the red/cyan glasses.",
    method: "Worth four-dot pattern for red/cyan glasses, at a near and a distance size.",
  },
  balance: {
    what: "How far the stronger eye has to be turned down so both eyes are seen equally often.",
    method: "Each eye sees its own C; the stronger eye's contrast follows a 1-up/1-down staircase.",
  },
};

const otherEye = (e: Side): Side => (e === "left" ? "right" : "left");

export function EyeTestsApp() {
  const store = useEyeTestStore();
  const [device, setDevice] = useState<DeviceCalibration | null>(null);
  const [glasses, setGlasses] = useState<GlassesRecord | null>(null);
  const [eyes, setEyes] = useState<{ redEye: Side; weakEye: Side }>({ redEye: "left", weakEye: "left" });
  const [mode, setMode] = useState<TestMode>("quick");
  const [view, setView] = useState<View>({ kind: "home" });
  const [loaded, setLoaded] = useState(false);
  const [runs, setRuns] = useState<Record<string, RunRecord[]>>({});
  const [saved, setSaved] = useState<{ results: StoredResult[]; where: "account" | "device" }>({ results: [], where: "device" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDevice(loadDevice());
    setGlasses(loadGlasses());
    const p = loadProfile();
    setEyes({ redEye: p.redEye, weakEye: p.weakEye });
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (view.kind !== "run") window.scrollTo({ top: 0 });
  }, [view.kind]);

  const go = (test: TestId) => {
    if (!device) return setView({ kind: "device", next: test });
    if (TEST_INFO[test].glasses && !glasses) return setView({ kind: "glasses", next: test });
    setView({ kind: "intro", test });
  };

  const begin = (test: TestId, eyeChoice: EyeChoice, weakEye: Side) => {
    const perEye = mode === "full" ? 2 : 1;
    const order: TestEye[] = TEST_INFO[test].glasses ? ["both"] : eyeChoice === "both" ? ["right", "left"] : [eyeChoice];
    const steps = order.flatMap((eye) => Array.from({ length: perEye }, (_, run) => ({ eye, run, runs: perEye })));
    setRuns({});
    setSaved({ results: [], where: "device" });
    setError(null);
    if (weakEye !== eyes.weakEye && test === "balance") setEyes((e) => ({ ...e, weakEye }));
    const plan = { test, mode, weakEye, steps };
    setView(TEST_INFO[test].glasses && steps.length === 1 ? { kind: "run", plan, step: 0 } : { kind: "cover", plan, step: 0 });
  };

  const geometry = device ? geometryOf(device) : null;
  const inks = useMemo(
    () => ({ red: glasses?.red ?? store.palette.red, cyan: glasses?.cyan ?? store.palette.cyan, board: store.palette.board, redEye: glasses?.redEye ?? eyes.redEye }),
    [glasses, store.palette, eyes.redEye],
  );

  const createFor = useCallback(
    (plan: Plan) =>
      (stageMinPx: number): Procedure => {
        const g = geometryOf(device!);
        switch (plan.test) {
          case "acuity":
            return acuityProcedure(acuityRange(g, stageMinPx));
          case "contrast":
            return contrastProcedure({ minWeber: minWeber() }, contrastLogmar(g, stageMinPx));
          case "stereo":
            return stereoProcedure(32);
          case "worth4":
            return worthProcedure(inks.redEye);
          case "balance":
            return balanceProcedure();
        }
      },
    [device, inks.redEye],
  );

  const finishRun = async (plan: Plan, step: number, run: RunRecord) => {
    const s = plan.steps[step];
    const r = plan.test === "stereo" ? stereoRunToArcsec(run, geometryOf(device!)) : run;
    const eyeRuns = [...(runs[s.eye] ?? []), r];
    setRuns((all) => ({ ...all, [s.eye]: eyeRuns }));
    let results = saved.results;
    let where = saved.where;
    if (eyeRuns.length === s.runs) {
      setSaving(true);
      try {
        const result = buildResult({
          test: plan.test,
          eye: s.eye,
          mode: plan.mode,
          device: device!,
          glassesCal: glasses ? { red: glasses.red, cyan: glasses.cyan, redEye: glasses.redEye } : null,
          runs: eyeRuns,
        });
        const out = await store.save(result);
        results = [...results, out.stored];
        where = out.where;
        setSaved({ results, where });
      } catch {
        setError("This result could not be saved.");
      } finally {
        setSaving(false);
      }
    }
    if (step + 1 < plan.steps.length) setView({ kind: "cover", plan, step: step + 1 });
    else setView({ kind: "done", results, where });
  };

  if (view.kind === "run" && geometry) {
    const s = view.plan.steps[view.step];
    const plan = view.plan;
    const step = view.step;
    return (
      <TestRunner
        key={`${step}`}
        create={createFor(plan)}
        geometry={geometry}
        inks={inks}
        weakEye={plan.weakEye}
        title={`${TEST_INFO[plan.test].name} · ${EYE_LABEL[s.eye]}${s.runs > 1 ? ` · run ${s.run + 1} of ${s.runs}` : ""}`}
        onDone={(run) => finishRun(plan, step, run)}
        onQuit={() => setView({ kind: "home" })}
      />
    );
  }

  return (
    <div className="play-shell">
      <SiteHeader />
      <main className="play-main">
        <div className="wrap tests-wrap">
          {!loaded ? null : view.kind === "device" ? (
            <DeviceCalibrationPanel
              current={device}
              onSave={(d) => {
                saveDevice(d);
                setDevice(d);
                if (view.next && TEST_INFO[view.next].glasses && !glasses) setView({ kind: "glasses", next: view.next });
                else setView(view.next ? { kind: "intro", test: view.next } : { kind: "home" });
              }}
              onCancel={() => setView({ kind: "home" })}
            />
          ) : view.kind === "glasses" ? (
            <GlassesCalibrationPanel
              palette={{ ...store.palette, red: glasses?.red ?? store.palette.red, cyan: glasses?.cyan ?? store.palette.cyan }}
              redEye={glasses?.redEye ?? eyes.redEye}
              onCancel={() => setView({ kind: "home" })}
              onSave={(g) => {
                const rec = { ...g, at: new Date().toISOString() };
                saveGlasses(rec);
                setGlasses(rec);
                store.saveLensColors(g.red, g.cyan);
                saveProfile({ ...loadProfile(), redEye: g.redEye });
                addPending({ redEye: g.redEye });
                setEyes((e) => ({ ...e, redEye: g.redEye }));
                setView(view.next ? { kind: "intro", test: view.next } : { kind: "home" });
              }}
            />
          ) : view.kind === "intro" ? (
            <Intro test={view.test} device={device!} mode={mode} weakEye={eyes.weakEye} onStart={begin} onBack={() => setView({ kind: "home" })} />
          ) : view.kind === "cover" ? (
            <Cover plan={view.plan} step={view.step} saving={saving} onStart={() => setView({ kind: "run", plan: view.plan, step: view.step })} onStop={() => setView({ kind: "done", results: saved.results, where: saved.where })} />
          ) : view.kind === "done" ? (
            <Done
              results={view.results}
              where={view.where}
              error={error}
              signedIn={!!store.user}
              onNote={store.setNote}
              onUseBalance={(v, weakEye) => {
                const p = loadProfile();
                saveProfile({ ...p, fellowContrast: v, weakEye });
                addPending({ fellowContrast: v, weakEye });
              }}
              onAgain={(t) => go(t)}
              onHome={() => setView({ kind: "home" })}
              weakEye={eyes.weakEye}
            />
          ) : (
            <Home
              device={device}
              glasses={glasses}
              mode={mode}
              signedIn={store.user}
              syncNote={store.syncNote}
              onMode={setMode}
              onDevice={() => setView({ kind: "device" })}
              onGlasses={() => setView({ kind: "glasses" })}
              onTest={go}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function Home(props: {
  device: DeviceCalibration | null;
  glasses: GlassesRecord | null;
  mode: TestMode;
  signedIn: unknown;
  syncNote: string | null;
  onMode(m: TestMode): void;
  onDevice(): void;
  onGlasses(): void;
  onTest(t: TestId): void;
}) {
  const { device, glasses } = props;
  const symbolPx = device ? arcminToPx(5, geometryOf(device)) : null;
  return (
    <>
      <section className="panel" data-testid="tests-home">
        <div className="panel-head">
          <h1 className="tests-title">Eye tests</h1>
          <Link className="btn btn-secondary btn-sm" href="/tests/history/" data-testid="history-link">
            History
          </Link>
        </div>
        <p className="muted">
          Track your eyesight over time, each eye separately, on phone or laptop. Tests are separate from the game and can be taken any time.
        </p>
        <p className="notice" data-testid="save-where">
          {props.signedIn === undefined
            ? " "
            : props.signedIn
              ? "Results are saved to your account."
              : (
                <>
                  Results are saved on this device. <Link href="/play/?signin=1">Sign in</Link> to keep them in your account.
                </>
              )}
        </p>
        {props.syncNote && <p className="notice">{props.syncNote}</p>}
      </section>

      <section className="panel" aria-labelledby="setup-title">
        <h2 id="setup-title">Setup</h2>
        <div className="cal-row">
          <div>
            <strong>Screen and distance</strong>
            <p className="muted" data-testid="device-status">
              {device
                ? `${DEVICE_LABEL[device.deviceType]}${device.diagonalInches ? `, ${device.diagonalInches}″ screen` : ""}, ${device.distanceMm / 10} cm away`
                : "Not set on this device yet."}
            </p>
            {symbolPx !== null && symbolPx < MIN_SYMBOL_PX && (
              <p className="error">Small symbols are under {MIN_SYMBOL_PX} pixels at this distance; sitting further away gives more accurate acuity results.</p>
            )}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={props.onDevice} data-testid="open-device">
            {device ? "Change" : "Set up"}
          </button>
        </div>
        <div className="cal-row">
          <div>
            <strong>Red/cyan glasses</strong>
            <p className="muted" data-testid="glasses-status">
              {glasses ? `Red lens over the ${glasses.redEye} eye, colours checked ${new Date(glasses.at).toLocaleDateString()}.` : "Not checked yet. Needed for the glasses tests."}
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={props.onGlasses} data-testid="open-glasses">
            {glasses ? "Check again" : "Set up"}
          </button>
        </div>
        <div className="field">
          <span className="field-label">Test length</span>
          <div className="seg" role="group" aria-label="Test length">
            <button type="button" aria-pressed={props.mode === "quick"} onClick={() => props.onMode("quick")} data-testid="mode-quick">
              Quick: one run
            </button>
            <button type="button" aria-pressed={props.mode === "full"} onClick={() => props.onMode("full")} data-testid="mode-full">
              Full: two runs, averaged
            </button>
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="list-title">
        <h2 id="list-title">Tests</h2>
        <ul className="test-list">
          {TEST_IDS.map((t) => (
            <li key={t}>
              <div>
                <strong>{TEST_INFO[t].name}</strong>
                {TEST_INFO[t].glasses && <span className="badge">Glasses on</span>}
                <p className="muted">{ABOUT[t].what}</p>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => props.onTest(t)} data-testid={`start-${t}`}>
                Start
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Intro({ test, device, mode, weakEye: initialWeak, onStart, onBack }: { test: TestId; device: DeviceCalibration; mode: TestMode; weakEye: Side; onStart(t: TestId, eye: EyeChoice, weakEye: Side): void; onBack(): void }) {
  const [eye, setEye] = useState<EyeChoice>("both");
  const [weakEye, setWeakEye] = useState<Side>(initialWeak);
  const glassesOn = TEST_INFO[test].glasses;
  return (
    <section className="panel" aria-labelledby="intro-title" data-testid="test-intro">
      <h2 id="intro-title">{TEST_INFO[test].name}</h2>
      <p className="muted">{ABOUT[test].what}</p>
      <ol className="steps">
        <li>Sit {device.distanceMm / 10} cm from the screen, as set up. Keep that distance during the test.</li>
        <li>Even room light, no lamp or window reflecting in the screen.</li>
        {glassesOn ? (
          <li>Put the red/cyan glasses on (over your usual glasses if you wear them). Keep both eyes open.</li>
        ) : (
          <li>Red/cyan glasses off. Wear your usual glasses or contact lenses, the same way every time.</li>
        )}
        {test === "contrast" && <li>Screen brightness to maximum; switch off auto-brightness, night mode and blue-light filters.</li>}
        {!glassesOn && <li>Cover one eye with your palm or a patch, without pressing on it. You will be told which.</li>}
        <li>There is no time limit. If you cannot see it, answer &ldquo;I can&apos;t see it&rdquo; or take your best guess.</li>
      </ol>
      {!glassesOn && (
        <div className="field">
          <span className="field-label">Eyes</span>
          <div className="seg" role="group" aria-label="Eyes to test">
            {(["both", "right", "left"] as const).map((e) => (
              <button key={e} type="button" aria-pressed={eye === e} onClick={() => setEye(e)} data-testid={`eyes-${e}`}>
                {e === "both" ? "Right, then left" : `${EYE_LABEL[e]} only`}
              </button>
            ))}
          </div>
        </div>
      )}
      {test === "balance" && (
        <div className="field">
          <span className="field-label">Weaker eye</span>
          <div className="seg" role="group" aria-label="Weaker eye">
            {(["left", "right"] as const).map((e) => (
              <button key={e} type="button" aria-pressed={weakEye === e} onClick={() => setWeakEye(e)}>
                {EYE_LABEL[e]}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="muted">
        {mode === "full" ? "Full test: two runs per eye, averaged." : "Quick test: one run per eye."} {ABOUT[test].method}
      </p>
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          Back
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onStart(test, eye, weakEye)} data-testid="intro-start">
          Start
        </button>
      </div>
    </section>
  );
}

function Cover({ plan, step, saving, onStart, onStop }: { plan: Plan; step: number; saving: boolean; onStart(): void; onStop(): void }) {
  const s = plan.steps[step];
  const covered = s.eye === "both" ? null : otherEye(s.eye);
  return (
    <section className="panel" aria-labelledby="cover-title" data-testid="test-cover">
      <h2 id="cover-title">
        {TEST_INFO[plan.test].name}: {EYE_LABEL[s.eye].toLowerCase()}
        {s.runs > 1 ? `, run ${s.run + 1} of ${s.runs}` : ""}
      </h2>
      {covered ? (
        <p className="cover-instruction" data-testid="cover-eye">
          Cover your <strong>{covered}</strong> eye.
        </p>
      ) : (
        <p className="cover-instruction">Glasses on, both eyes open.</p>
      )}
      {step > 0 && <p className="muted">Rest your eyes for a moment if you like.</p>}
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={onStop} disabled={saving}>
          Stop here
        </button>
        <button type="button" className="btn btn-primary" onClick={onStart} disabled={saving} data-testid="cover-start">
          {saving ? "Saving…" : "Start"}
        </button>
      </div>
    </section>
  );
}

function Done(props: {
  results: StoredResult[];
  where: "account" | "device";
  error: string | null;
  signedIn: boolean;
  weakEye: Side;
  onNote(r: StoredResult, note: string): Promise<void>;
  onUseBalance(v: number, weakEye: Side): void;
  onAgain(t: TestId): void;
  onHome(): void;
}) {
  const test = props.results[0]?.test;
  return (
    <section className="panel" aria-labelledby="done-title" data-testid="test-done">
      <h2 id="done-title">{test ? `${TEST_INFO[test].name}: result` : "Test stopped"}</h2>
      {props.results.length > 0 && (
        <p className="muted">{props.where === "account" ? "Saved to your account." : props.signedIn ? "Saved on this device; it will be copied to your account next time." : "Saved on this device."}</p>
      )}
      {props.error && <p className="error">{props.error}</p>}
      {props.results.map((r) => (
        <ResultCard key={r.id} r={r} onNote={props.onNote} onUseBalance={props.onUseBalance} weakEye={props.weakEye} />
      ))}
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={props.onHome} data-testid="done-home">
          All tests
        </button>
        <Link className="btn btn-secondary" href="/tests/history/">
          History
        </Link>
        {test && (
          <button type="button" className="btn btn-primary" onClick={() => props.onAgain(test)}>
            Test again
          </button>
        )}
      </div>
    </section>
  );
}

function ResultCard({ r, onNote, onUseBalance, weakEye }: { r: StoredResult; onNote(r: StoredResult, note: string): Promise<void>; onUseBalance(v: number, weakEye: Side): void; weakEye: Side }) {
  const f = formatResult(r);
  const floor = formatFloor(r.test, r.floor);
  const [note, setNote] = useState(r.note ?? "");
  const [noteState, setNoteState] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const atFloor = r.floor !== null && typeof r.result === "number" && (r.test === "stereo" ? r.result <= r.floor * 1.05 : r.test === "acuity" ? r.result <= r.floor + 0.02 : r.result >= r.floor - 0.02);
  const diff = r.runDiff;
  return (
    <div className="result-card" data-testid={`result-${r.eye}`}>
      <div className="result-eye">{EYE_LABEL[r.eye]}</div>
      <div className="result-main" data-testid="result-value">
        {f.main}
      </div>
      {f.extra.map((x) => (
        <div key={x} className="muted">
          {x}
        </div>
      ))}
      {diff !== null && (
        <div className="muted">
          Run 1: {formatResult({ test: r.test, result: r.runs[0].result }).main} · Run 2: {formatResult({ test: r.test, result: r.runs[1].result }).main} · difference{" "}
          {r.test === "stereo" ? `${Math.round(diff)} arcsec` : r.test === "balance" ? `${Math.round(diff * 100)} points` : diff.toFixed(2)}
        </div>
      )}
      {floor && <div className="muted">{floor}</div>}
      {atFloor && <p className="notice">This is at the limit of what this screen setup can show; your true value may be better. A longer distance extends the range.</p>}
      {r.test === "balance" && typeof r.result === "number" && (
        <div className="actions" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={applied}
            onClick={() => {
              onUseBalance(r.result as number, weakEye);
              setApplied(true);
            }}
            data-testid="use-balance"
          >
            {applied ? `Game eye balance set to ${Math.round((r.result as number) * 100)} %` : "Use in the game"}
          </button>
        </div>
      )}
      <label className="field-label" htmlFor={`note-${r.id}`} style={{ marginTop: 12 }}>
        Note (optional)
      </label>
      <textarea
        id={`note-${r.id}`}
        className="input"
        rows={2}
        maxLength={500}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setNoteState(null);
        }}
        onBlur={() => {
          if ((r.note ?? "") === note) return;
          onNote(r, note)
            .then(() => setNoteState("Note saved."))
            .catch(() => setNoteState("Note could not be saved."));
        }}
        data-testid="result-note"
      />
      {noteState && <p className="muted">{noteState}</p>}
    </div>
  );
}
