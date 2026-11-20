import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { Timestamp, addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { EYE_TESTS, resultToDoc } from "../../src/lib/eyeTestsCloud";
import { sampleResult } from "../../src/vision/fixtures";
import { DEFAULT_PROFILE } from "../../src/game/adaptation";
import { PLAYERS, profileToDoc } from "../../src/lib/cloud";

const OWNER = "andybendik@gmail.com";
let env: RulesTestEnvironment;

const profile = () => profileToDoc({ ...DEFAULT_PROFILE, history: [] });
const newDoc = () => ({ ...profile(), trialStartedAt: serverTimestamp(), updatedAt: serverTimestamp() });
const daysAgo = (d: number) => Timestamp.fromMillis(Date.now() - d * 86400000);

async function seedPlayer(uid: string, startedDaysAgo: number, extra: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), PLAYERS, uid), {
      ...profile(),
      trialStartedAt: daysAgo(startedDaysAgo),
      updatedAt: daysAgo(startedDaysAgo),
      ...extra,
    });
  });
}

const player = (uid: string) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore();

beforeAll(async () => {
  const staged = readFileSync("firestore.rules", "utf8");
  // The hub repo sits next to this one on the owner's machine; elsewhere the hub check is skipped.
  const hub = existsSync("../hub/firestore.rules") ? readFileSync("../hub/firestore.rules", "utf8") : null;
  if (hub) {
    // The staged file must keep every hub/quire rule line verbatim. Hub already carries a copy of the
    // Amblyotetris block; that block is staged here (firebase/amblyotetris.rules.snippet), so it may differ.
    const hubOwn = hub.replace(/\n[^\n]*---- Amblyotetris[\s\S]*?---- end Amblyotetris ----/, "");
    expect(hubOwn).toContain("match /users/{userEmail}/{document=**}");
    for (const line of hubOwn.split("\n").filter((l) => l.trim())) expect(staged).toContain(line);
  }
  const block = staged.match(/ *\/\/ ---- Amblyotetris[\s\S]*?---- end Amblyotetris ----\n/)?.[0];
  expect(block).toBe(readFileSync("firebase/amblyotetris.rules.snippet", "utf8"));
  env = await initializeTestEnvironment({
    projectId: "demo-amblyotetris-rules",
    firestore: { rules: staged, host: "127.0.0.1", port: 8180 },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
});

afterAll(async () => {
  await env?.cleanup();
});

describe("amblyotetrisPlayers", () => {
  it("a signed-in player creates their own document with a server trial start", async () => {
    await assertSucceeds(setDoc(doc(player("alice"), PLAYERS, "alice"), newDoc()));
    await assertSucceeds(getDoc(doc(player("alice"), PLAYERS, "alice")));
  });

  it("guests and other players can neither read nor write it", async () => {
    await seedPlayer("alice", 1);
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), PLAYERS, "alice")));
    await assertFails(getDoc(doc(player("bob"), PLAYERS, "alice")));
    await assertFails(updateDoc(doc(player("bob"), PLAYERS, "alice"), { ...profile(), updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(player("bob"), PLAYERS, "carol"), newDoc()));
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), PLAYERS, "x"), newDoc()));
  });

  it("the client cannot backdate the trial or grant itself access", async () => {
    const db = player("alice");
    await assertFails(setDoc(doc(db, PLAYERS, "alice"), { ...newDoc(), trialStartedAt: daysAgo(-30) }));
    await assertFails(setDoc(doc(db, PLAYERS, "alice"), { ...newDoc(), entitled: true }));
    await seedPlayer("alice", 1);
    await assertFails(updateDoc(doc(db, PLAYERS, "alice"), { trialStartedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, PLAYERS, "alice"), { entitled: true, updatedAt: serverTimestamp() }));
  });

  it("enforces the adaptive bounds and the field allow-list", async () => {
    const db = player("alice");
    await seedPlayer("alice", 1);
    const ref = doc(db, PLAYERS, "alice");
    const ok = { ...profile(), updatedAt: serverTimestamp() };
    await assertSucceeds(updateDoc(ref, { ...ok, speed: 12, complexity: 5, fellowContrast: 1 }));
    await assertSucceeds(updateDoc(ref, { ...ok, speed: 1, complexity: 1, fellowContrast: 0.1 }));
    await assertFails(updateDoc(ref, { ...ok, speed: 13 }));
    await assertFails(updateDoc(ref, { ...ok, speed: 0 }));
    await assertFails(updateDoc(ref, { ...ok, speed: 2.5 }));
    await assertFails(updateDoc(ref, { ...ok, complexity: 6 }));
    await assertFails(updateDoc(ref, { ...ok, fellowContrast: 0.05 }));
    await assertFails(updateDoc(ref, { ...ok, fellowContrast: 1.2 }));
    await assertFails(updateDoc(ref, { ...ok, mode: "cheat" }));
    await assertFails(updateDoc(ref, { ...ok, history: Array.from({ length: 31 }, () => ({})) }));
    await assertFails(updateDoc(ref, { ...ok, nickname: "x" }));
    // Speed-up settings: optional (older docs lack them), bounded when present.
    await assertSucceeds(updateDoc(ref, { ...ok, speedUpEveryMs: 30000, speedUpStep: 3 }));
    await assertSucceeds(updateDoc(ref, { ...ok, speedUpEveryMs: 300000, speedUpStep: 1 }));
    await assertFails(updateDoc(ref, { ...ok, speedUpEveryMs: 45000 }));
    await assertFails(updateDoc(ref, { ...ok, speedUpStep: 4 }));
    await assertFails(updateDoc(ref, { ...ok, speedUpStep: 0 }));
    await assertFails(updateDoc(ref, { ...ok, speedUpStep: 1.5 }));
    await assertFails(updateDoc(ref, { ...profile(), updatedAt: daysAgo(3) }));
  });

  it("documents saved before the speed-up settings existed still update", async () => {
    const { speedUpEveryMs: _e, speedUpStep: _s, ...legacy } = profile();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), PLAYERS, "dave"), { ...legacy, trialStartedAt: daysAgo(1), updatedAt: daysAgo(1) });
    });
    await assertSucceeds(updateDoc(doc(player("dave"), PLAYERS, "dave"), { ...legacy, speed: 4, updatedAt: serverTimestamp() }));
  });

  it("saves are allowed during the 7-day trial and blocked after it", async () => {
    await seedPlayer("alice", 6.9);
    await assertSucceeds(updateDoc(doc(player("alice"), PLAYERS, "alice"), { ...profile(), speed: 4, updatedAt: serverTimestamp() }));
    await seedPlayer("bob", 7.1);
    await assertFails(updateDoc(doc(player("bob"), PLAYERS, "bob"), { ...profile(), speed: 4, updatedAt: serverTimestamp() }));
    // Progress stays readable after the trial (shown on the paywall).
    await assertSucceeds(getDoc(doc(player("bob"), PLAYERS, "bob")));
  });

  it("an entitled player keeps saving after the trial", async () => {
    await seedPlayer("carol", 30, { entitled: true });
    await assertSucceeds(updateDoc(doc(player("carol"), PLAYERS, "carol"), { ...profile(), speed: 5, updatedAt: serverTimestamp() }));
  });

  it("players cannot delete their document", async () => {
    await seedPlayer("alice", 1);
    await assertFails(deleteDoc(doc(player("alice"), PLAYERS, "alice")));
  });
});

describe("amblyotetrisPlayers/{uid}/eyeTests", () => {
  const tests = (uid: string, as = uid) => collection(player(as), PLAYERS, uid, EYE_TESTS);
  const result = () => ({ ...resultToDoc(sampleResult()), createdAt: serverTimestamp() });

  it("a player saves and reads their own results, even without a player document", async () => {
    const ref = await assertSucceeds(addDoc(tests("alice"), result()));
    await assertSucceeds(getDoc(ref));
  });

  it("results save after the game trial has ended", async () => {
    await seedPlayer("bob", 30);
    await assertSucceeds(addDoc(tests("bob"), result()));
  });

  it("other users cannot read or write them", async () => {
    const ref = await assertSucceeds(addDoc(tests("alice"), result()));
    await assertFails(getDoc(doc(player("bob"), ref.path)));
    await assertFails(addDoc(tests("alice", "bob"), result()));
  });

  it("rejects invalid results", async () => {
    await assertFails(addDoc(tests("alice"), { ...result(), test: "flashcards" }));
    await assertFails(addDoc(tests("alice"), { ...result(), extra: 1 }));
    await assertFails(addDoc(tests("alice"), { ...result(), createdAt: daysAgo(1) }));
    const run = sampleResult().runs[0];
    await assertFails(addDoc(tests("alice"), { ...result(), runs: [run, run, run] }));
    await assertFails(addDoc(tests("alice"), { ...result(), note: "x".repeat(501) }));
  });

  it("only the note can change, and nothing can be deleted", async () => {
    const ref = await assertSucceeds(addDoc(tests("alice"), result()));
    const mine = doc(player("alice"), ref.path);
    await assertSucceeds(updateDoc(mine, { note: "after a long day" }));
    await assertSucceeds(updateDoc(mine, { note: null }));
    await assertFails(updateDoc(mine, { result: -0.3 }));
    await assertFails(deleteDoc(mine));
  });
});

describe("existing hub / CV builder rules are preserved", () => {
  const owner = () => env.authenticatedContext("owner-uid", { email: OWNER, email_verified: true }).firestore();

  it("the owner still reads and writes users/{owner}/**", async () => {
    await assertSucceeds(setDoc(doc(owner(), `users/${OWNER}/hub/meta`), { a: 1 }));
    await assertSucceeds(getDoc(doc(owner(), `users/${OWNER}/docs/doc_iu_cv`)));
    await assertSucceeds(setDoc(doc(owner(), `users/${OWNER}/jobs/j1`), { a: 1 }));
  });

  it("game players and unverified owners cannot touch the owner tree", async () => {
    await assertFails(getDoc(doc(player("alice"), `users/${OWNER}/hub/meta`)));
    await assertFails(setDoc(doc(player("alice"), `users/alice@example.com/hub/meta`), { a: 1 }));
    const unverified = env.authenticatedContext("u", { email: OWNER, email_verified: false }).firestore();
    await assertFails(getDoc(doc(unverified, `users/${OWNER}/hub/meta`)));
  });

  it("everything else stays closed, including for the owner", async () => {
    await assertFails(getDoc(doc(owner(), "other/x")));
    await assertFails(setDoc(doc(player("alice"), "amblyotetrisOther/alice"), { a: 1 }));
  });
});
