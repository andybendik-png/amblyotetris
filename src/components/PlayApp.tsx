"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { applyResult, DEFAULT_PROFILE, type Adaptation, type GameResult, type Profile } from "@/game/adaptation";
import { loadProfile, saveProfile } from "@/game/storage";
import { trialStatus, type TrialStatus } from "@/lib/trial";
import type { CloudPlayer } from "@/lib/cloud";
import {
  completeEmailLink,
  getFirebase,
  loadOrCreatePlayer,
  pendingEmailLink,
  rememberedEmail,
  savePlayer,
  savePlayerColors,
  sendEmailLink,
  signInWithGoogle,
  signOutUser,
  type FirebaseHandles,
} from "@/lib/firebase";
import { AccountPanel, type AuthAvailability } from "./AccountPanel";
import { GameBoard } from "./GameBoard";
import { ColorDialog, Paywall, ResultPanel, SetupPanel } from "./Panels";
import { loadPalette, savePalette, type Palette } from "@/game/palette";
import { SiteHeader } from "./SiteHeader";
import { applyPending, clearPending, loadPending } from "@/vision/settings";

type View = "setup" | "game" | "result" | "paywall";

/** Plain-words messages for Firebase Auth error codes; never blames the player. */
function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "Sign-in window closed before finishing. Try again when ready.";
  if (code === "auth/invalid-action-code" || code === "auth/expired-action-code")
    return "That sign-in link has expired or was already used. Request a new one below.";
  if (code === "auth/invalid-email") return "That email address could not be used. Check it and try again.";
  if (code === "auth/network-request-failed") return "Could not reach the sign-in service. Check your connection and try again.";
  if (code === "auth/unauthorized-domain" || code === "auth/operation-not-allowed")
    return "Sign-in is not switched on for this address yet. Free play still works.";
  return "Sign-in did not complete. Please try again.";
}

export function PlayApp() {
  const [fb, setFb] = useState<FirebaseHandles | null>(null);
  const [availability, setAvailability] = useState<AuthAvailability>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [player, setPlayer] = useState<CloudPlayer | null>(null);
  const [profile, setProfile] = useState<Profile>({ ...DEFAULT_PROFILE, history: [] });
  const [palette, setPalette] = useState<Palette>(() => loadPalette(null, null));
  const [view, setView] = useState<View>("setup");
  const [adaptation, setAdaptation] = useState<Adaptation | null>(null);
  const [roundKey, setRoundKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [colorsOpen, setColorsOpen] = useState(false);
  const paywallShown = useRef(false);

  const trial: TrialStatus | null = player ? trialStatus(player.trialStartedAtMs, now, player.entitled) : null;
  const adaptive = !!user && !!trial?.adaptive;

  // Colours: saved locally (one set per signed-in user, guest set when signed out) and,
  // when signed in, to the player document. Cloud colours win on sign-in; if the document
  // has none yet, this device's colours are uploaded.
  const uid = user?.uid ?? null;
  useEffect(() => setPalette(loadPalette(uid)), [uid]);
  const colorSync = useRef<number | undefined>(undefined);
  const changePalette = useCallback(
    (p: Palette) => {
      setPalette(p);
      savePalette(p, uid);
      window.clearTimeout(colorSync.current);
      if (fb && user && player) {
        // Colour pickers fire continuously while dragging; write once they settle.
        colorSync.current = window.setTimeout(() => {
          savePlayerColors(fb.db, user, p).catch(() => {
            /* kept locally; after the trial the shared rules refuse cloud writes */
          });
        }, 600);
      }
    },
    [uid, fb, user, player],
  );
  useEffect(() => () => window.clearTimeout(colorSync.current), []);

  // Local (guest) profile first, so play never waits on the network.
  // Settings chosen in the eye tests (eye balance, lens and weaker eye) are applied here:
  // to the local profile at once, and to the signed-in profile once it has loaded.
  useEffect(() => {
    const local = loadProfile();
    const pending = applyPending(local, loadPending());
    if (pending) saveProfile(pending);
    setProfile(pending ?? local);
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    getFirebase()
      .then(async (h) => {
        if (cancelled) return;
        if (!h) {
          clearPending();
          setAvailability("unavailable");
          return;
        }
        setFb(h);
        setAvailability("ready");
        unsub = onAuthStateChanged(h.auth, (u) => {
          if (!u) clearPending(); // signed out: the local profile already has them
          setUser(u);
        });
        if (pendingEmailLink(h.auth)) {
          const email = rememberedEmail();
          if (!email) {
            setNeedsEmailConfirm(true);
            return;
          }
          setBusy(true);
          try {
            await completeEmailLink(h.auth, email);
          } catch (e) {
            setAuthError(authMessage(e));
          } finally {
            setBusy(false);
          }
        }
      })
      .catch(() => setAvailability("unavailable"));
    if (new URLSearchParams(window.location.search).has("signin") || window.location.hash === "#account") {
      window.setTimeout(() => document.getElementById("account")?.scrollIntoView({ block: "start" }), 50);
    }
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  // Signed in: load (or create) the cloud player; signed out: back to the local profile.
  useEffect(() => {
    if (!fb) return;
    if (!user) {
      setPlayer(null);
      setProfile(loadProfile());
      paywallShown.current = false;
      return;
    }
    let cancelled = false;
    setBusy(true);
    const localColors = loadPalette(user.uid);
    loadOrCreatePlayer(fb.db, user, loadProfile())
      .then((p) => {
        if (cancelled) return;
        setPlayer(p);
        if (p.colors) {
          setPalette(p.colors);
          savePalette(p.colors, user.uid);
        } else {
          savePlayerColors(fb.db, user, localColors).catch(() => {});
        }
        const pending = applyPending(p.profile, loadPending());
        clearPending();
        if (pending) {
          savePlayer(fb.db, user, pending).catch(() => {
            /* after the trial the shared rules refuse profile writes; kept for this visit */
          });
          setPlayer({ ...p, profile: pending });
        }
        setProfile(pending ?? p.profile);
        setNow(Date.now());
        setAuthError(null);
        const s = trialStatus(p.trialStartedAtMs, Date.now(), p.entitled);
        if (s.state === "expired" && !paywallShown.current) {
          paywallShown.current = true;
          setView((v) => (v === "setup" ? "paywall" : v));
        }
      })
      .catch(() => {
        if (!cancelled) setAuthError("Your saved progress could not be loaded. Check your connection and reload the page.");
      })
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [fb, user]);

  const onEnd = useCallback(
    (result: GameResult) => {
      const a = applyResult(profile, result, adaptive);
      setAdaptation(a);
      setProfile(a.next);
      setView("result");
      if (adaptive && fb && user) {
        setSaveNote("Saving to your account…");
        savePlayer(fb.db, user, a.next)
          .then(() => {
            setPlayer((p) => (p ? { ...p, profile: a.next } : p));
            setSaveNote("Saved to your account.");
          })
          .catch(() => setSaveNote("Could not save to your account. This game is kept on this device until you reload."));
      } else {
        const ok = saveProfile(a.next);
        setSaveNote(ok ? null : "This browser is not allowing local saves, so this game will not be remembered.");
      }
    },
    [profile, adaptive, fb, user],
  );

  const changeSettings = (p: Profile) => {
    setProfile(p);
    if (!adaptive) saveProfile(p);
  };

  const start = () => {
    setRoundKey((k) => k + 1);
    setSaveNote(null);
    setView("game");
    window.scrollTo({ top: 0 });
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setAuthError(null);
    try {
      await fn();
    } catch (e) {
      setAuthError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const gotoSignIn = () => {
    setView("setup");
    window.setTimeout(() => document.getElementById("account")?.scrollIntoView({ block: "start" }), 30);
  };

  if (view === "game") {
    return (
      <GameBoard
        key={roundKey}
        profile={profile}
        palette={palette}
        signedIn={!!user}
        onPaletteChange={changePalette}
        onEnd={onEnd}
        onQuit={() => setView("setup")}
      />
    );
  }

  return (
    <div className="play-shell">
      <SiteHeader />
      <main className="play-main">
        <div className="wrap">
          {view === "paywall" && trial && <Paywall profile={profile} trial={trial} onFreePlay={() => setView("setup")} />}
          {(view === "setup" || view === "result") && (
            <div className="setup-grid">
              <div>
                {view === "result" && adaptation ? (
                  <ResultPanel
                    adaptation={adaptation}
                    adaptive={adaptive}
                    signedIn={!!user}
                    saveNote={saveNote}
                    onAgain={start}
                    onSettings={() => setView("setup")}
                    onSignIn={gotoSignIn}
                  />
                ) : (
                  <SetupPanel
                    profile={profile}
                    palette={palette}
                    adaptive={adaptive}
                    onChange={changeSettings}
                    onStart={start}
                    onColors={() => setColorsOpen(true)}
                  />
                )}
                {colorsOpen && (
                  <ColorDialog
                    palette={palette}
                    profile={profile}
                    signedIn={!!user}
                    onChange={changePalette}
                    onClose={() => setColorsOpen(false)}
                  />
                )}
              </div>
              <div>
                <AccountPanel
                  availability={availability}
                  user={user}
                  trial={trial}
                  busy={busy}
                  error={authError}
                  linkSentTo={linkSentTo}
                  needsEmailConfirm={needsEmailConfirm}
                  onGoogle={() => fb && run(() => signInWithGoogle(fb.auth))}
                  onSendLink={(email) =>
                    fb &&
                    run(async () => {
                      await sendEmailLink(fb.auth, email);
                      setLinkSentTo(email);
                    })
                  }
                  onConfirmLink={(email) =>
                    fb &&
                    run(async () => {
                      await completeEmailLink(fb.auth, email);
                      setNeedsEmailConfirm(false);
                    })
                  }
                  onSignOut={() => fb && run(async () => {
                    await signOutUser(fb.auth);
                    setView("setup");
                    setAdaptation(null);
                  })}
                  onShowPlans={() => setView("paywall")}
                />
                {user && player && (
                  <section className="panel" aria-labelledby="progress-title" data-testid="progress">
                    <h2 id="progress-title">Your progress</h2>
                    <div className="stats">
                      <div className="stat">
                        <span className="stat-label">Games</span>
                        <span className="stat-value" data-testid="games-played">{profile.gamesPlayed}</span>
                      </div>
                      <div className="stat">
                        <span className="stat-label">Best</span>
                        <span className="stat-value">{profile.bestScore}</span>
                      </div>
                      <div className="stat">
                        <span className="stat-label">Speed</span>
                        <span className="stat-value" data-testid="cloud-speed">{profile.speed}</span>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
