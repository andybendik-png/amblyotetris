# Amblyotetris: notes

Tetris for red/cyan glasses. The falling piece (and its ghost) is drawn for the weaker eye at full
contrast; the stack is drawn for the stronger eye at an adjustable contrast ("eye balance"). Glasses only:
solid cells on a grey #e8e8e8 field, no grid lines, no non-glasses mode. Source idea: `/workspace/grok-history/chats/08cd56a9-…txt`
(no 3D-Tetris chat `3138f261` exists on the box). Tetris only, no flashcards, no medical claims or disclaimers.

## Product
- Site nav (all pages): About the game, Research, Contact, Sign in / My account (live auth state, cached in
  localStorage `amblyotetris.signedInAs` for instant render), Play. Mobile: menu button.
- `/` landing: one CTA ("Play free now"), how it works, research summary (`#research`, cited studies), what adapts, plans, FAQ.
- `/about/`: simple game description with an on-page contents nav. `/contact/`: form (topic, message, name) that opens
  the visitor's email app addressed to the owner (static site, no backend).
- One continuous game: no time limit, it ends only on top-out. Level = min(20, start level + floor(elapsed / "Speed up
  every") × "Speed increase"), timer-based only. Settings: speed up every 0.5/1/2/3/5 min (default 1), speed increase
  +1–3 levels (default 1); saved in the profile (localStorage and Firestore `speedUpEveryMs`, `speedUpStep`).
- HUD: score, time played, current level.
- Scoring: line clears only (100/300/500/800 × current level); no points for soft or hard drops. No line counter in the HUD.
- Pieces are dealt by the standard 7-bag randomizer: each run of seven is one of every piece, shuffled (seeded RNG),
  so all seven appear equally often. There is no piece-mix setting.
- Pieces spawn fully visible. Next piece shown top-right in the falling-piece (weaker-eye) colour.
- Colours: dialog opened from "Colours" on the setup panel or during a game (pauses the game while open).
- `/play/`: guest play with no sign-up (manual speed / eye balance, saved in localStorage).
- Sign in (Google popup with redirect fallback, or email link) → 7-day no-card trial of adaptive
  training. Every finished game runs `adapt()` and the profile is saved to Firestore.
- After 7 days: paywall screen (progress summary, disabled "Subscribe (not available yet)", "Keep playing
  free"). No payment integration. Free play continues; nothing more is saved to the cloud.
- Colours (`src/game/palette.ts`, "Colours" panel on `/play/`): red lens, cyan lens, background, board,
  falling piece, stack, plus reset to defaults. Saved in localStorage only (`amblyotetris.colors.v1`, and
  `.{uid}` per signed-in user, which starts from the guest set). Not synced to Firestore: the staged
  `validProfile` uses `keys().hasOnly([...])` with no colour field, and the rules are not to be edited here.
  Cloud sync would need a `colors` key added to that list (rules change via hub).

## SEO
- `SITE_URL` in `src/lib/site.ts` (https://amblyotetris.web.app) drives `metadataBase`, canonicals, sitemap and robots.
- Every page: unique title/description, canonical (with trailing slash, matching Hosting's `trailingSlash`), Open Graph +
  Twitter card with `public/og.png` (1200×630). 404 is `noindex`.
- `/robots.txt` (allow all + sitemap) and `/sitemap.xml` are generated at build (`src/app/robots.ts`, `sitemap.ts`).
- Landing has JSON-LD (WebSite + VideoGame/WebApplication, free) and an FAQ entry on amblyopia.
- Checked with superstatic (Hosting's serving engine): robots/sitemap/og.png 200, `/about` → 301 `/about/`.
- Owner to do: verify the site in Google Search Console and submit `sitemap.xml`.

## Adaptive rule (`src/game/adaptation.ts`)
- Runs after each game (games are endless and end on top-out); it sets the next game's starting speed and contrast.
- performance = 0.6 × min(1, lines-per-minute / target) + 0.4 × survival; target = 4 + 0.6 × (starting speed − 1);
  survival = min(1, time lasted / 3 min).
- Tough (top-out within the first 2 minutes, or performance < 0.5) → every setting one step easier.
  Good (≥ 0.85, having lasted 2 minutes or more) → one step harder. Otherwise hold.
- The speed-up timer and step are the player's own settings and are never adapted.
- Bounds: speed 1–12 (step 1), stronger-eye contrast 0.10–1.00 (step 0.05).
  Same bounds are enforced in Firestore rules, plus `speedUpEveryMs` ∈ {30000, 60000, 120000, 180000, 300000} and
  `speedUpStep` 1–3 (both optional so older documents still save).
- `complexity` (former piece mix) is still written, fixed at its saved value (default 2), only because the shared
  Firestore rules require it (1–5). Dropping it needs a rules change via hub.

## Firebase
- Project `andrius-apps`. No keys in the repo or bundle: on Hosting the app reads `/__/firebase/init.json`.
  On localhost it uses emulators under the offline project `demo-amblyotetris`
  (Auth 127.0.0.1:9199, Firestore 127.0.0.1:8180; 8080/9099 are used by another project's emulators on this box).
- Data: `amblyotetrisPlayers/{uid}` only. The shared rules require a `mode` field; the client always writes
  `mode: "dichoptic"` (`DOC_MODE` in `src/lib/cloud.ts`) so the rules did not change. `trialStartedAt` = server timestamp on create, immutable;
  `entitled` can only be set by an admin (bypassing rules). Saves are rejected by rules after 7 days unless entitled.
- Rules: `firestore.rules` = hub/quire rules verbatim + the block in `firebase/amblyotetris.rules.snippet`.
  2026-11-17: the snippet gained the optional `speedUpEveryMs` / `speedUpStep` fields (and was re-synced with the staged
  block, which already had `colors`). Needs a rules deploy before signed-in saves include them.
  The rules test fails if any line of `../hub/firestore.rules` is missing from the staged file.
  Hub/quire files were not edited. The owner tree `users/andybendik@gmail.com/**` is unchanged.

## Eye tests (`/tests/`, `/tests/history/`)
Separate from the game; free, no trial gating. Code: `src/vision/` (pure logic + tests), `src/components/tests/`.
- Calibration (per browser, `amblyotetris.device.v1`): device type, screen diagonal in inches + detected
  resolution → CSS px/mm; viewing distance (defaults phone/tablet 40, laptop 50, desktop 60 cm). Physical
  px/mm = CSS px/mm × devicePixelRatio; canvases draw at device pixels. Warning when a logMAR 0 symbol is under 5 px.
- Glasses check (`amblyotetris.glassesCal.v1`): red/cyan ink strength turned down until the other eye stops seeing
  it; colours also saved to the game palette, red-lens eye to the game profile.
- Methods (comments in `src/vision/procedures.ts`): acuity = Landolt C, 8 orientations, Best PEST, 24 trials (FrACT);
  contrast = 2.8° Landolt C, Best PEST on log Weber contrast, logCS, bit-stealing grey levels (assumes sRGB);
  stereo = random-dot stereogram, 2-down/1-up over whole-pixel disparity, arcsec, floor = 1 px;
  four-dot = Worth 4-dot for red/cyan, near 6° and distance 1.25°; balance = dichoptic Landolt C, 1-up/1-down on
  the stronger eye's contrast (not a standard clinical test). "I can't see it" counts as wrong; no time limit.
  Quick = 1 run, full = 2 runs averaged (both stored, `runDiff`). `methodVersion` per test in `TEST_INFO` (`src/vision/types.ts`):
  bump it whenever a procedure changes.
- Storage: signed-in → `amblyotetrisPlayers/{uid}/eyeTests/{id}` (rules in the snippet; create-only except `note`);
  guests → `amblyotetris.eyeTests.v1`, uploaded and removed locally on the next sign-in.
- Eye balance "Use in the game" and the glasses check write `amblyotetris.pendingSettings.v1`; `PlayApp` applies it
  to the local profile on load and to the cloud profile once it has loaded.
- History: default filter = this device's type + distance (±2 cm); anaglyph glasses are implied by the test.
  OLS trend per eye (stereo on a log scale). Acuity changes under 0.1 logMAR are drawn as rings ("normal variation").
- Known limits: anaglyph crosstalk can leak faint monocular cues in the stereogram; contrast assumes sRGB gamma
  and maximum brightness; the diagonal must be the screen the browser is on.

## Verification (2026-11-08)
- `npm run typecheck`: pass.
- `npm test`: 63 unit tests pass (engine, adaptation incl. 500-session bounds walk, storage, render colours, trial, cloud mapping,
  auth-setup planning).
- `npm run test:rules`: 10 tests pass on the real Firestore emulator (own-doc isolation, no backdating,
  no self-entitlement, field bounds, 7-day cut-off, entitled after trial, no delete, hub owner tree intact).
- `npm run build`: static export to `out/`.
- `npm run e2e:emu`: 17 Playwright tests pass headless at 390×844 and 1280×800, against the real Auth +
  Firestore emulators: landing (CTA above the fold, no overflow, no placeholder text, no console errors),
  404, guest play (glasses check, piece moves and a row clears via a canvas-reading bot, sliders, pause, hard drop, top-out, local persistence), keyboard,
  email-link sign-in → trial badge → tough game adapts 3→2 / 50%→45% → saved in
  Firestore → restored in a fresh session, email-link confirm on another device, trial backdated
  past 7 days → paywall → free play with no cloud write, Google sign-in via the emulator popup.
- Not verified: anything against production Auth/Firestore (see "Missing / unverified").

## Deploy readiness (2026-11-08)
Done (project `andrius-apps`, via the logged-in Firebase CLI owner account; no tokens read or printed):
- Hosting site `amblyotetris` created (https://amblyotetris.web.app). `.firebaserc` maps hosting target
  `amblyotetris` → site `amblyotetris`; `firebase.json` serves `out/` for that target. Nothing is deployed to it yet.
- Auth: `amblyotetris.web.app` and `amblyotetris.firebaseapp.com` added to authorized domains (all 7 existing
  domains kept). The Email/Password provider was off; it is now on with email link allowed (`passwordRequired`
  false). Google sign-in was already on (not changed).
- Firestore rules: the live production ruleset (released 2026-11-02) equals `../hub/firestore.rules`; the staged
  `firestore.rules` contains every live/hub line and only adds the header comment + the Amblyotetris block.
  `firebase deploy --only firestore:rules --dry-run` compiled it on the production compiler; not deployed.

Helpers (both use firebase-tools' own authenticated client from the installed CLI, same as quire's
`scripts/lib/firestore-cli.ts`, and refuse to run unless the CLI is logged in as the owner):
- `node scripts/auth-setup.mjs [--apply] [--site <id>]`: reports/sets authorized domains for the site on the
  `amblyotetris` target (only `amblyotetris*` sites accepted) and email-link sign-in, via the Identity Toolkit
  Admin v2 config API. Re-reads and verifies after `--apply`. Planning logic is unit-tested (`scripts/auth-plan.test.ts`).
- `node scripts/rules-check.mjs`: read-only; fails if any line of the live ruleset or of hub's file is missing
  from the staged `firestore.rules`.

### Coordinator deploy commands
```bash
export PATH=/home/box/.local/jre21/bin:$HOME/.local/bin:$PATH
cd /workspace/dev/amblyotetris
npm ci && npm run typecheck && npm test && npm run build
node scripts/auth-setup.mjs                  # expect "pendingChanges": "none"
# Firestore rules: only once hub's concurrent rules change has landed.
#   Preferred: paste firebase/amblyotetris.rules.snippet into hub/firestore.rules above the final deny
#   block and deploy from hub. Otherwise re-stage here (current hub file + snippet), then:
node scripts/rules-check.mjs                 # must exit 0 (no live/hub line missing)
npm run test:rules                           # emulator: game rules + hub owner tree intact
firebase deploy --only firestore:rules --project andrius-apps
# Hosting
firebase deploy --only hosting:amblyotetris --project andrius-apps
curl -s https://amblyotetris.web.app/__/firebase/init.json | grep -o '"projectId": *"[^"]*"'   # andrius-apps
```
Until the rules are live, signed-in players see "Your saved progress could not be loaded"; guest play is unaffected.

### Missing / unverified
- Not deployed: Hosting and Firestore rules (by instruction). `/__/firebase/init.json` on the new site returns
  404 until the first Hosting release, so the production Firebase init is unverified.
- No hosting dry-run: in firebase-tools 15.34.1 it creates an (unreleased) site version, so it was skipped.
- Production sign-in not exercised (emulators only): email delivery from Firebase's default sender/template,
  Google popup on amblyotetris.web.app. The app uses `authDomain` from init.json (`andrius-apps.firebaseapp.com`
  expected); the redirect fallback (used only when popups are blocked) may fail in browsers that partition
  third-party storage.
- Project-wide side effect: with the Email/Password provider on, anyone can create unverified email/password
  accounts through the public API. Hub/quire owner access requires `email_verified == true`, so it is unaffected;
  such accounts could only create their own `amblyotetrisPlayers/{uid}` trial doc.
- The firebase-tools `lib/` modules used by the helpers are not a semver-stable public API (checked against 15.34.1).
- This repo has no git remote, so nothing was pushed.

## Auto-deploy (GitHub Actions, 2026-11-27)

Pushes to `main` (and manual `workflow_dispatch`) run `.github/workflows/deploy.yml`: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, then Firebase Hosting target `amblyotetris` on project `andrius-apps` (https://amblyotetris.web.app). Auth is the GitHub secret `FIREBASE_SERVICE_ACCOUNT_ANDRIUS_APPS` (service account `gha-firebase-hosting@andrius-apps.iam.gserviceaccount.com`, Firebase Hosting Admin + Service Account User). Firestore rules are not deployed by CI — they are shared with hub/quire, so a bad rules push from one repo would overwrite the others. Manual hosting deploy is still:

```bash
firebase deploy --only hosting:amblyotetris --project andrius-apps
```

- 2026-11-27: Claude auto-merge (.github/workflows/claude-automerge.yml): any push to claude/** is merged into main (no-ff; NOTES/PROGRESS/*.md conflicts union-merged, code conflicts fail and leave main untouched), gated with install/test/build, pushed, then deploy.yml is dispatched. Deploy concurrency now queues instead of cancelling.
- 2026-11-27: automerge test line (claude/automerge-test).
