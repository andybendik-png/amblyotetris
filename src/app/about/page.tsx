import type { Metadata } from "next";
import { pageOg } from "@/lib/site";
import Link from "next/link";
import { BOUNDS } from "@/game/adaptation";
import { COMPLEXITY_LABELS } from "@/game/pieces";
import { DEFAULT_ROUND_MS } from "@/game/engine";
import { TRIAL_DAYS } from "@/lib/trial";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "About the game",
  description: "How Amblyotetris works: dichoptic Tetris for amblyopia (lazy eye) with red/cyan glasses. Glasses and colours, controls, scoring and adaptive training.",
  alternates: { canonical: "/about/" },
  openGraph: pageOg("/about/", "About the game | Amblyotetris", "How Amblyotetris works: dichoptic Tetris for amblyopia (lazy eye) with red/cyan glasses. Glasses and colours, controls, scoring and adaptive training."),
};

const roundMinutes = DEFAULT_ROUND_MS / 60000;
const pct = (v: number) => `${Math.round(v * 100)}%`;

const TOC = [
  ["idea", "The idea"],
  ["glasses", "Glasses and colours"],
  ["play", "How to play"],
  ["controls", "Controls"],
  ["scoring", "Scoring"],
  ["adaptive", "Adaptive training"],
] as const;

export default function About() {
  return (
    <>
      <SiteHeader />
      <main className="wrap doc">
        <header className="doc-head">
          <h1>About the game</h1>
          <p className="section-lede">Amblyotetris is Tetris played with red/cyan glasses, so that both eyes have to work together.</p>
        </header>
        <div className="doc-layout">
          <nav className="toc" aria-label="On this page">
            <p className="toc-title">On this page</p>
            <ol>
              {TOC.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`}>{label}</a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="doc-body">
            <section id="idea">
              <h2>The idea</h2>
              <p>
                With red/cyan glasses on, each eye sees a different part of the board. Your weaker eye sees the falling piece
                at full strength. Your stronger eye sees the stack of landed pieces, at a contrast you can turn down. To place a
                piece well you need both pictures at once.
              </p>
            </section>
            <section id="glasses">
              <h2>Glasses and colours</h2>
              <p>
                Any two-colour 3D glasses work: red/cyan, red/green or red/blue. Before a round, tell the game which eye is weaker and which side the red lens is on.
                A quick check shows two squares: with only your weaker eye open, one should stay dark and the other should fade
                into the grey.
              </p>
              <p>
                Lenses and screens differ, so every colour can be changed under <strong>Colours</strong>, before a round or
                during one. The game pauses while you adjust.
              </p>
            </section>
            <section id="play">
              <h2>How to play</h2>
              <p>
                Move and rotate the falling piece to fill complete rows. Full rows clear. The next piece is shown in the top
                right corner. A round lasts up to {roundMinutes} minutes, or until the stack reaches the top.
              </p>
            </section>
            <section id="controls">
              <h2>Controls</h2>
              <dl className="keys">
                <dt>← → or A D</dt>
                <dd>Move</dd>
                <dt>↑, W or X</dt>
                <dd>Rotate</dd>
                <dt>Z</dt>
                <dd>Rotate back</dd>
                <dt>↓ or S</dt>
                <dd>Move down faster</dd>
                <dt>Space</dt>
                <dd>Drop</dd>
                <dt>P or Esc</dt>
                <dd>Pause</dd>
              </dl>
              <p>On a phone or tablet, use the buttons under the board.</p>
            </section>
            <section id="scoring">
              <h2>Scoring</h2>
              <p>
                Only cleared rows score: 100 points for one row, 300 for two, 500 for three and 800 for four at once, times the
                current level. Moving or dropping a piece scores nothing.
              </p>
            </section>
            <section id="adaptive">
              <h2>Adaptive training</h2>
              <p>
                Free play lets you set speed, piece mix and eye balance yourself. Sign in for {TRIAL_DAYS} days of adaptive
                training, free and with no card: after each round the game adjusts those three settings, one step at a time.
              </p>
              <ul>
                <li>
                  Speed: level {BOUNDS.speed.min} to {BOUNDS.speed.max}
                </li>
                <li>
                  Piece mix: {COMPLEXITY_LABELS[BOUNDS.complexity.min]} to {COMPLEXITY_LABELS[BOUNDS.complexity.max]}
                </li>
                <li>
                  Eye balance: {pct(BOUNDS.fellowContrast.min)} to {pct(BOUNDS.fellowContrast.max)}
                </li>
              </ul>
              <p>A strong round steps every setting up, a tough round steps them down, and anything in between holds.</p>
            </section>
            <div className="hero-actions">
              <Link className="btn btn-primary" href="/play/">
                Play free now
              </Link>
              <Link className="btn btn-secondary" href="/contact/">
                Ask a question
              </Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
