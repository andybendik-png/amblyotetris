# Amblyotetris: notes

Tetris for red/cyan glasses. The falling piece (and its ghost) is drawn for the weaker eye at full
contrast; the stack is drawn for the stronger eye at an adjustable contrast ("eye balance"). There is
also a "Without glasses" full-colour mode. Source idea: `/workspace/grok-history/chats/08cd56a9-…txt`
(no 3D-Tetris chat `3138f261` exists on the box). Tetris only, no flashcards, no medical claims or disclaimers.

## Product
- `/` landing: one CTA ("Play free now"), how it works, what adapts (bounds read from code), plans, FAQ.
- `/play/`: guest play with no sign-up (manual speed / piece mix / eye balance, saved in localStorage).
- Sign in (Google popup with redirect fallback, or email link) → 7-day no-card trial of adaptive
  training. Every finished round runs `adapt()` and the profile is saved to Firestore.
- After 7 days: paywall screen (progress summary, disabled "Subscribe (not available yet)", "Keep playing
  free"). No payment integration. Free play continues; nothing more is saved to the cloud.

## Adaptive rule (`src/game/adaptation.ts`)
- performance = 0.6 × min(1, lines-per-minute / target) + 0.4 × survival; target = 4 + 0.6 × (speed − 1).
- Good (≥ 0.85, no top-out) → every setting one step harder. Tough (< 0.5, or top-out before half the round)
  → one step easier. Otherwise hold. Eye balance only adapts in glasses mode.
- Bounds: speed 1–12 (step 1), piece mix 1–5 (Gentle…Expert), stronger-eye contrast 0.10–1.00 (step 0.05).
  Same bounds are enforced in Firestore rules.

## Firebase
- Project `andrius-apps`. No keys in the repo or bundle: on Hosting the app reads `/__/firebase/init.json`.
  On localhost it uses emulators under the offline project `demo-amblyotetris`
  (Auth 127.0.0.1:9199, Firestore 127.0.0.1:8180; 8080/9099 are used by another project's emulators on this box).
- Data: `amblyotetrisPlayers/{uid}` only. `trialStartedAt` = server timestamp on create, immutable;
  `entitled` can only be set by an admin (bypassing rules). Saves are rejected by rules after 7 days unless entitled.
- Rules: `firestore.rules` = hub/quire rules verbatim + the block in `firebase/amblyotetris.rules.snippet`.
  The rules test fails if any line of `../hub/firestore.rules` is missing from the staged file.
  Hub/quire files were not edited. The owner tree `users/andybendik@gmail.com/**` is unchanged.

## Verification (2026-11-08)
- `npm run typecheck`: pass.
- `npm test`: 48 unit tests pass (engine, adaptation incl. 500-session bounds walk, storage, trial, cloud mapping).
- `npm run test:rules`: 10 tests pass on the real Firestore emulator (own-doc isolation, no backdating,
  no self-entitlement, field bounds, 7-day cut-off, entitled after trial, no delete, hub owner tree intact).
- `npm run build`: static export to `out/`.
- `npm run e2e:emu`: 15 Playwright tests pass headless at 390×844 and 1280×800, against the real Auth +
  Firestore emulators: landing (CTA above the fold, no overflow, no placeholder text, no console errors),
  404, guest play (glasses check, sliders, pause, hard drop, top-out, local persistence), keyboard,
  email-link sign-in → trial badge → tough round adapts 3→2 / Relaxed→Gentle / 50%→45% → saved in
  Firestore → restored in a fresh session, email-link confirm on another device, trial backdated
  past 7 days → paywall → free play with no cloud write, Google sign-in via the emulator popup.
- Not verified: anything against production Auth/Firestore (see below).

## Deploy (not done yet)
```bash
export PATH=/home/box/.local/jre21/bin:$HOME/.local/bin:$PATH
cd /workspace/dev/amblyotetris
npm ci && npm run build
# 1. Hosting site (site IDs are global; if taken use amblyotetris-app and update .firebaserc)
firebase hosting:sites:create amblyotetris --project andrius-apps
# 2. Auth: authorize the new domains (existing quire helper, uses the logged-in CLI)
(cd /workspace/dev/quire && npx tsx scripts/add-auth-domains.ts amblyotetris.web.app amblyotetris.firebaseapp.com)
# 3. Auth: check Google + email-link sign-in; --apply turns email-link on if it is off
ACCESS_TOKEN=… node scripts/auth-setup.mjs amblyotetris.web.app amblyotetris.firebaseapp.com
ACCESS_TOKEN=… node scripts/auth-setup.mjs --apply amblyotetris.web.app amblyotetris.firebaseapp.com
# 4. Firestore rules: add firebase/amblyotetris.rules.snippet to the project ruleset.
#    Either paste it into hub/firestore.rules (and quire's copy) above the final deny block and deploy
#    from there, or, after `npm run test:rules` passes against the current hub file, deploy this staged file:
firebase deploy --only firestore:rules --project andrius-apps
# 5. Hosting
firebase deploy --only hosting:amblyotetris --project andrius-apps
```
Until step 4 is live, signed-in players see "Your saved progress could not be loaded"; guest play is unaffected.
