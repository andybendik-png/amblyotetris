# Claude Code context: Amblyotetris

Tetris for red/cyan glasses with adaptive progression. Read `NOTES.md` first (product, rule, Firebase, deploy).

## Stack
Next.js 16 static export (`out/`), React 19, TypeScript strict, Firebase JS SDK 13, Vitest, Playwright 1.64.1
(pinned to match the cached Chromium 1248 on this box).

## Layout
- `src/game/`: pure engine (`engine.ts`, `pieces.ts`, `rng.ts`), adaptive rule (`adaptation.ts`),
  local storage (`storage.ts`), canvas renderer (`render.ts`).
- `src/lib/`: `trial.ts` (7-day trial), `cloud.ts` (Firestore doc mapping), `firebase.ts` (runtime config, auth, saves).
- `src/components/`: `PlayApp` (state machine: setup / game / result / paywall), `GameBoard`, `Panels`, `AccountPanel`.
- `firestore.rules` (staged combined ruleset) + `firebase/amblyotetris.rules.snippet` (the only addition).
- `tests/rules/` (Firestore emulator), `tests/e2e/` (Playwright + Auth/Firestore emulators).

## Commands
```bash
export PATH=/home/box/.local/jre21/bin:$HOME/.local/bin:$PATH   # Java for emulators, firebase CLI
npm run typecheck && npm test
npm run test:rules          # Firestore emulator on :8180
npm run build && npm run e2e:emu   # Auth :9199 + Firestore :8180, static server :4173
```

## Constraints
- Tetris only. No flashcards, disclaimers, invented claims, testimonials, prices or placeholder text.
- Never edit `/workspace/dev/hub` or `/workspace/dev/quire`; rules changes are staged here and documented.
- Keep `users/andybendik@gmail.com/**` rules byte-identical to hub's; game data lives only in `amblyotetrisPlayers/{uid}`.
- No Firebase keys in the repo: Hosting `/__/firebase/init.json` at runtime, emulators on localhost.
- Git: after committing on the working branch, push it and fast-forward merge it into `main`, then push `main` (owner's standing instruction). Do not deploy unless asked.
- No screenshots, and do not ask about them unless absolutely necessary or the owner asks.
