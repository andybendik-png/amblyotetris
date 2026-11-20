"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { addEyeTest, getFirebase, listEyeTests, savePlayerColors, setEyeTestNote, type FirebaseHandles } from "@/lib/firebase";
import { loadPalette, savePalette, type Palette } from "@/game/palette";
import { addLocalResult, loadLocalResults, removeLocalResults, setLocalNote } from "@/vision/records";
import type { EyeTestResult, StoredResult } from "@/vision/types";

export interface EyeTestStore {
  /** undefined while sign-in state is unknown. */
  user: User | null | undefined;
  /** Upload status of results saved on this device before signing in. */
  syncNote: string | null;
  save(r: EyeTestResult): Promise<{ stored: StoredResult; where: "account" | "device" }>;
  setNote(r: StoredResult, note: string): Promise<void>;
  list(): Promise<StoredResult[]>;
  /** The game palette for this user (lens colours are shared with the game). */
  palette: Palette;
  saveLensColors(red: string, cyan: string): Palette;
}

const strip = ({ id: _id, ...r }: StoredResult): EyeTestResult => r;

/**
 * Where results live: the signed-in account (always, no trial needed), otherwise this
 * device. Results saved on this device are uploaded and removed locally on sign-in.
 */
export function useEyeTestStore(): EyeTestStore {
  const [fb, setFb] = useState<FirebaseHandles | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const syncing = useRef(false);
  const uid = user?.uid ?? null;
  const [palette, setPalette] = useState<Palette>(() => loadPalette(null, null));
  useEffect(() => {
    if (user !== undefined) setPalette(loadPalette(uid));
  }, [user, uid]);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    getFirebase()
      .then((h) => {
        if (cancelled) return;
        if (!h) return setUser(null);
        setFb(h);
        unsub = onAuthStateChanged(h.auth, setUser);
      })
      .catch(() => !cancelled && setUser(null));
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  useEffect(() => {
    if (!fb || !user || syncing.current) return;
    const local = loadLocalResults();
    if (!local.length) return;
    syncing.current = true;
    setSyncNote(`Copying ${local.length} result${local.length === 1 ? "" : "s"} from this device to your account…`);
    (async () => {
      let done = 0;
      for (const r of local) {
        try {
          await addEyeTest(fb.db, user, strip(r));
          removeLocalResults([r.id]);
          done++;
        } catch {
          /* kept on this device; retried next time */
        }
      }
      setSyncNote(done === local.length ? "Results from this device are now in your account." : "Some results could not be copied to your account yet. They stay on this device and are retried next time.");
      syncing.current = false;
    })();
  }, [fb, user]);

  const save = useCallback(
    async (r: EyeTestResult) => {
      if (fb && user) {
        try {
          return { stored: await addEyeTest(fb.db, user, r), where: "account" as const };
        } catch {
          /* offline or refused: keep it here, uploaded on the next sign-in */
        }
      }
      return { stored: addLocalResult(r), where: "device" as const };
    },
    [fb, user],
  );

  const setNote = useCallback(
    async (r: StoredResult, note: string) => {
      if (r.id.startsWith("local-")) setLocalNote(r.id, note);
      else if (fb && user) await setEyeTestNote(fb.db, user, r.id, note);
    },
    [fb, user],
  );

  const list = useCallback(async () => {
    const local = loadLocalResults();
    if (!fb || !user) return local;
    const cloud = await listEyeTests(fb.db, user);
    return [...cloud, ...local].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  }, [fb, user]);

  const saveLensColors = useCallback(
    (red: string, cyan: string) => {
      const p = { ...loadPalette(uid), red, cyan };
      savePalette(p, uid);
      setPalette(p);
      if (fb && user)
        savePlayerColors(fb.db, user, p).catch(() => {
          /* no player document yet, or after the trial: kept on this device */
        });
      return p;
    },
    [fb, user, uid],
  );

  return { user, syncNote, save, setNote, list, palette, saveLensColors };
}
