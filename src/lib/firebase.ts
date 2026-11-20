"use client";
/**
 * Firebase is configured at runtime, never from keys in the bundle:
 * - On Firebase Hosting, `/__/firebase/init.json` is served for project andrius-apps.
 * - On localhost without it, the app talks to the local Auth + Firestore emulators
 *   under the offline demo project `demo-amblyotetris` (tests and local development).
 */
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  connectAuthEmulator,
  initializeAuth,
  browserPopupRedirectResolver,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  getDocs,
  type Firestore,
} from "firebase/firestore";
import type { Profile } from "../game/adaptation";
import { PLAYERS, docToPlayer, paletteToDoc, profileToDoc, type CloudPlayer } from "./cloud";
import type { Palette } from "../game/palette";
import { EYE_TESTS, docToResult, resultToDoc } from "./eyeTestsCloud";
import type { EyeTestResult, StoredResult } from "../vision/types";

export const EMULATOR_PROJECT = "demo-amblyotetris";
export const EMAIL_KEY = "amblyotetris.emailForSignIn";

export interface FirebaseHandles {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  emulated: boolean;
}

interface InitJson {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  messagingSenderId?: string;
  storageBucket?: string;
}

let pending: Promise<FirebaseHandles | null> | null = null;

function isLocalHost(): boolean {
  return ["localhost", "127.0.0.1"].includes(window.location.hostname);
}

async function readHostingConfig(): Promise<InitJson | null> {
  try {
    const res = await fetch("/__/firebase/init.json", { cache: "no-store" });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) return null;
    const json = (await res.json()) as InitJson;
    return json.apiKey && json.projectId ? json : null;
  } catch {
    return null;
  }
}

async function init(): Promise<FirebaseHandles | null> {
  const hosted = isLocalHost() ? null : await readHostingConfig();
  let emulated = false;
  let app: FirebaseApp;
  if (hosted) {
    app = getApps()[0] ?? initializeApp(hosted);
  } else if (isLocalHost()) {
    emulated = true;
    app =
      getApps()[0] ??
      initializeApp({ apiKey: "demo-api-key", authDomain: "localhost", projectId: EMULATOR_PROJECT, appId: "demo-app" });
  } else {
    return null;
  }
  const auth = initializeAuth(app, {
    persistence: browserLocalPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const db = getFirestore(app);
  if (emulated) {
    connectAuthEmulator(auth, "http://127.0.0.1:9199", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8180);
  }
  return { app, auth, db, emulated };
}

/** Resolves to null when sign-in is not available on this address. */
export function getFirebase(): Promise<FirebaseHandles | null> {
  if (!pending) pending = init();
  return pending;
}

export async function signInWithGoogle(auth: Auth): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}

export async function sendEmailLink(auth: Auth, email: string): Promise<void> {
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/play/`,
    handleCodeInApp: true,
  });
  try {
    window.localStorage.setItem(EMAIL_KEY, email);
  } catch {
    /* storage blocked: the player will be asked for the address again */
  }
}

export function pendingEmailLink(auth: Auth): boolean {
  return isSignInWithEmailLink(auth, window.location.href);
}

export function rememberedEmail(): string | null {
  try {
    return window.localStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
}

export async function completeEmailLink(auth: Auth, email: string): Promise<void> {
  await signInWithEmailLink(auth, email, window.location.href);
  try {
    window.localStorage.removeItem(EMAIL_KEY);
  } catch {
    /* ignore */
  }
  // Drop the one-time code from the address bar.
  window.history.replaceState(null, "", "/play/");
}

export function signOutUser(auth: Auth): Promise<void> {
  return signOut(auth);
}

/** Load the player's document, creating it (and starting the trial) on first sign-in. */
export async function loadOrCreatePlayer(db: Firestore, user: User, seed: Profile): Promise<CloudPlayer> {
  const ref = doc(db, PLAYERS, user.uid);
  const snap = await getDoc(ref);
  const existing = docToPlayer(snap.data());
  if (existing) return existing;
  await setDoc(ref, { ...profileToDoc(seed), trialStartedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  const created = docToPlayer((await getDoc(ref)).data());
  if (!created) throw new Error("Your progress could not be set up. Please try again.");
  return created;
}

export async function savePlayer(db: Firestore, user: User, profile: Profile): Promise<void> {
  await updateDoc(doc(db, PLAYERS, user.uid), { ...profileToDoc(profile), updatedAt: serverTimestamp() });
}

/** Save only the colours (merged into the existing document). */
export async function savePlayerColors(db: Firestore, user: User, colors: Palette): Promise<void> {
  await updateDoc(doc(db, PLAYERS, user.uid), { colors: paletteToDoc(colors), updatedAt: serverTimestamp() });
}

/** Save one eye-test result; returns the stored copy with its document id. */
export async function addEyeTest(db: Firestore, user: User, r: EyeTestResult): Promise<StoredResult> {
  const ref = await addDoc(collection(db, PLAYERS, user.uid, EYE_TESTS), { ...resultToDoc(r), createdAt: serverTimestamp() });
  return { ...r, id: ref.id };
}

/** All of the player's eye-test results, oldest first. */
export async function listEyeTests(db: Firestore, user: User): Promise<StoredResult[]> {
  const snap = await getDocs(collection(db, PLAYERS, user.uid, EYE_TESTS));
  const out: StoredResult[] = [];
  snap.forEach((d) => {
    const r = docToResult(d.id, d.data());
    if (r) out.push(r);
  });
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export async function setEyeTestNote(db: Firestore, user: User, id: string, note: string | null): Promise<void> {
  await updateDoc(doc(db, PLAYERS, user.uid, EYE_TESTS, id), { note: note && note.trim() ? note.slice(0, 500) : null });
}
