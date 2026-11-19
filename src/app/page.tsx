import Link from "next/link";
import { BOUNDS } from "@/game/adaptation";
import { COMPLEXITY_LABELS } from "@/game/pieces";
import { DEFAULT_ROUND_MS } from "@/game/engine";
import { FIELD_COLOR, pieceColor, stackColor } from "@/game/render";
import { TRIAL_DAYS } from "@/lib/trial";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { Glasses, LENS } from "@/components/Glasses";

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: `${SITE_URL}/`, name: SITE_NAME, inLanguage: "en" },
    {
      "@type": ["VideoGame", "WebApplication"],
      "@id": `${SITE_URL}/#game`,
      name: SITE_NAME,
      url: `${SITE_URL}/play/`,
      description:
        "Dichoptic Tetris for amblyopia (lazy eye), played with red/cyan glasses: the falling piece is shown to the weaker eye and the stack to the stronger eye.",
      genre: "Puzzle",
      gamePlatform: "Web browser",
      applicationCategory: "GameApplication",
      operatingSystem: "Any",
      playMode: "SinglePlayer",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
  ],
};

const roundMinutes = DEFAULT_ROUND_MS / 60000;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Board illustration, drawn like the game: grey field, solid shapes, piece for the weaker eye, stack for the stronger. */
const HERO_VIEW = { weakEye: "left", redEye: "left", fellowContrast: 0.6 } as const;

function HeroBoard() {
  const c = 24;
  const cells = (pts: [number, number][], fill: string, key: string) =>
    pts.map(([x, y], i) => <rect key={`${key}${i}`} x={x * c} y={y * c} width={c + 0.75} height={c + 0.75} fill={fill} />);
  const stack: [number, number][] = [
    [0, 17], [1, 17], [2, 17], [5, 17], [6, 17], [7, 17], [8, 17], [9, 17],
    [0, 16], [1, 16], [2, 16], [6, 16], [7, 16], [8, 16], [9, 16],
    [0, 15], [1, 15], [7, 15], [8, 15], [9, 15],
    [0, 14], [8, 14], [9, 14],
  ];
  const piece: [number, number][] = [[3, 9], [4, 9], [4, 10], [5, 10]];
  return (
    <svg viewBox={`0 0 ${10 * c} ${18 * c}`} role="img" aria-label="Game board: a falling piece above the stack on a grey background">
      <rect width={10 * c} height={18 * c} fill={FIELD_COLOR} />
      {cells(stack, stackColor(HERO_VIEW), "s")}
      {cells(piece, pieceColor(HERO_VIEW), "p")}
      <rect x={1} y={1} width={10 * c - 2} height={18 * c - 2} fill="none" stroke="#000" strokeWidth={2} />
    </svg>
  );
}

export default function Landing() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <SiteHeader />
      <div className="wrap">
        <main>
          <section className="hero" aria-labelledby="hero-title">
            <div>
              <figure className="hero-glasses">
                <Glasses left={LENS.red} right={LENS.cyan} width={220} title="Red/cyan 3D glasses" />
                <figcaption>
                  <span className="glasses-variants" aria-hidden="true">
                    <Glasses left={LENS.red} right={LENS.green} width={44} />
                    <Glasses left={LENS.red} right={LENS.blue} width={44} />
                  </span>
                  Red/cyan, red/green or red/blue glasses
                </figcaption>
              </figure>
              <span className="eyebrow">Tetris for amblyopia (lazy eye)</span>
              <h1 id="hero-title">One game. Two eyes. Both needed.</h1>
              <p className="lede">
                Put on 3D glasses and the board splits between your eyes: your weaker eye sees the falling piece at
                full strength, your stronger eye sees the stack at a contrast you set. To land a piece, you need both
                views together.
              </p>
              <div className="hero-actions">
                <Link className="btn btn-primary" href="/play/">
                  Play free now
                </Link>
                <span className="hero-note">No sign-up. Keyboard or touch.</span>
              </div>
            </div>
            <div className="hero-art">
              <HeroBoard />
            </div>
          </section>

          <section className="section" aria-labelledby="how-title">
            <h2 id="how-title">How a session works</h2>
            <div className="grid-3">
              <div className="card">
                <span className="step-num">1</span>
                <h3>Set up your glasses</h3>
                <p>
                  Tell the game which eye is weaker and which lens is red. A quick check confirms each eye sees only its
                  own colour.
                </p>
              </div>
              <div className="card">
                <span className="step-num">2</span>
                <h3>Play a {roundMinutes}-minute round</h3>
                <p>Classic falling-block play: move, rotate, clear lines. The round ends when time runs out or the stack reaches the top.</p>
              </div>
              <div className="card">
                <span className="step-num">3</span>
                <h3>The next round adapts</h3>
                <p>Your line rate and how long you lasted decide whether the next round gets harder, easier or stays the same.</p>
              </div>
            </div>
          </section>

          <section className="section" id="research" aria-labelledby="research-title">
            <h2 id="research-title">What research has found</h2>
            <p className="section-lede">
              Dichoptic games, where each eye sees part of the picture, have been tested in several clinical studies. A short
              summary of the published results:
            </p>
            <div className="grid-2">
              <div className="card">
                <h3>Adults</h3>
                <ul className="study-list">
                  <li>
                    In a 2013 study, adults with amblyopia played a dichoptic version of Tetris for 1 hour a day for 2 weeks. Their
                    weaker eye&apos;s sharpness and their 3D (stereo) vision improved more than in a group who played the same game
                    with the stronger eye patched.
                    <cite>Li et al., Current Biology, 2013</cite>
                  </li>
                  <li>
                    A larger 2018 trial with older children, teenagers and adults playing at home for 6 weeks found similar small
                    gains with the dichoptic game and with a placebo version of the game.
                    <cite>Gao et al. (BRAVO), JAMA Ophthalmology, 2018</cite>
                  </li>
                </ul>
              </div>
              <div className="card">
                <h3>Children</h3>
                <ul className="study-list">
                  <li>
                    Children aged 4 to 10 who played a binocular iPad game for 2 weeks gained about 1.5 lines on an eye chart,
                    compared with about 0.7 lines for children who wore a patch.
                    <cite>Kelly et al., JAMA Ophthalmology, 2016</cite>
                  </li>
                  <li>
                    In a 16-week trial of 385 children aged 5 to 12, a binocular game improved sharpness by about 1 line, a little
                    less than patching (about 1.35 lines). Many children played less than planned.
                    <cite>Holmes et al. (PEDIG), JAMA Ophthalmology, 2016</cite>
                  </li>
                </ul>
              </div>
            </div>
            <p className="research-note">
              In short: gains have been seen in both children and adults, mostly over weeks of regular play, and results depend
              a lot on how consistently people play.
            </p>
          </section>

          <section className="section" aria-labelledby="adapt-title">
            <h2 id="adapt-title">Three settings adapt to how you play</h2>
            <p className="section-lede">Every change is one step at a time, inside fixed limits, and shown to you after each round.</p>
            <div className="grid-3">
              <div className="card">
                <h3>Speed</h3>
                <p>How fast pieces fall at the start of the round.</p>
                <p className="range">
                  Level {BOUNDS.speed.min} to {BOUNDS.speed.max}
                </p>
              </div>
              <div className="card">
                <h3>Eye balance</h3>
                <p>Contrast of the stack shown to your stronger eye. The weaker eye always gets full contrast.</p>
                <p className="range">
                  {pct(BOUNDS.fellowContrast.min)} to {pct(BOUNDS.fellowContrast.max)}, in {pct(BOUNDS.fellowContrast.step)} steps
                </p>
              </div>
              <div className="card">
                <h3>Piece mix</h3>
                <p>All seven pieces at every tier, from a mix favouring the forgiving ones up to one heavy in the awkward S and Z shapes.</p>
                <p className="range">
                  {COMPLEXITY_LABELS[BOUNDS.complexity.min]} to {COMPLEXITY_LABELS[BOUNDS.complexity.max]}
                </p>
              </div>
            </div>
            <div className="rule-box">
              <strong>The rule, in full</strong>
              <ul>
                <li>Strong round (good line rate, no top-out): each setting steps up.</li>
                <li>Tough round (slow line rate or an early top-out): each setting steps down.</li>
                <li>Anything in between: settings hold.</li>
              </ul>
            </div>
          </section>

          <section className="section" aria-labelledby="plans-title">
            <h2 id="plans-title">Start free, keep what you build</h2>
            <div className="plans">
              <div className="card plan">
                <h3>Free play</h3>
                <p className="price">Always free, no account</p>
                <ul>
                  <li>Full game with red/cyan glasses</li>
                  <li>Set speed, eye balance and piece mix yourself</li>
                  <li>Best score kept on this device</li>
                </ul>
                <Link className="btn btn-secondary btn-block" href="/play/">
                  Play free now
                </Link>
              </div>
              <div className="card plan featured">
                <h3>Adaptive training</h3>
                <p className="price">Free for {TRIAL_DAYS} days, no card</p>
                <ul>
                  <li>Every round tunes the next one for you</li>
                  <li>Progress saved to your account, on any device</li>
                  <li>Sign in with Google or an email link</li>
                </ul>
                <Link className="btn btn-primary btn-block" href="/play/?signin=1">
                  Start {TRIAL_DAYS}-day free trial
                </Link>
              </div>
            </div>
          </section>

          <section className="section" aria-labelledby="faq-title">
            <h2 id="faq-title">Questions</h2>
            <div className="faq">
              <details>
                <summary>What is amblyopia?</summary>
                <p>
                  Amblyopia, often called lazy eye, is when one eye sees less sharply than the other because the brain relies
                  mostly on the stronger eye. Amblyotetris shows each eye a different part of the game, so the weaker eye has
                  to take part.
                </p>
              </details>
              <details>
                <summary>What glasses do I need?</summary>
                <p>
                  Any two-colour 3D (anaglyph) glasses: red/cyan, red/green or red/blue. You choose which eye has the red
                  lens in the game settings, and you can match the game&apos;s colours to your lenses under Colours.
                </p>
              </details>
              <details>
                <summary>Do I need an account?</summary>
                <p>No. Free play works straight away. Sign in only if you want adaptive training and progress saved to your account.</p>
              </details>
              <details>
                <summary>What happens after the {TRIAL_DAYS} days?</summary>
                <p>
                  Your progress stays in your account and free play keeps working. Continuing adaptive training needs a
                  paid plan; plans are not on sale yet. Nothing is charged, and no card is ever asked for during the trial.
                </p>
              </details>
              <details>
                <summary>How do I control the game?</summary>
                <p>
                  Keyboard: arrow keys to move and soft drop, Up or X to rotate, Z to rotate back, Space to hard drop, P to
                  pause. On a phone or tablet, use the on-screen buttons.
                </p>
              </details>
            </div>
          </section>

          <section className="section closing" aria-labelledby="close-title">
            <h2 id="close-title">Rounds last up to {roundMinutes} minutes. Start one now.</h2>
            <div className="hero-actions">
              <Link className="btn btn-primary" href="/play/">
                Play free now
              </Link>
            </div>
          </section>
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
