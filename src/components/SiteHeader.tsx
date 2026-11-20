"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Last known sign-in, so the header shows the right state before Firebase has loaded. */
const HINT_KEY = "amblyotetris.signedInAs";

const LINKS = [
  { href: "/about/", label: "About the game" },
  { href: "/tests/", label: "Eye tests" },
  { href: "/#research", label: "Research" },
  { href: "/contact/", label: "Contact" },
];

function readHint(): string | null {
  try {
    return window.localStorage.getItem(HINT_KEY);
  } catch {
    return null;
  }
}

function writeHint(v: string | null) {
  try {
    if (v) window.localStorage.setItem(HINT_KEY, v);
    else window.localStorage.removeItem(HINT_KEY);
  } catch {
    /* storage blocked: the header waits for Firebase instead */
  }
}

/** Signed-in email (or "" for a signed-in user without one), null when signed out. */
function useSignedInAs(): string | null | undefined {
  const [who, setWho] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setWho(readHint());
    let unsub: (() => void) | undefined;
    let cancelled = false;
    Promise.all([import("@/lib/firebase"), import("firebase/auth")])
      .then(async ([{ getFirebase }, { onAuthStateChanged }]) => {
        const h = await getFirebase();
        if (cancelled) return;
        if (!h) {
          setWho(null);
          return;
        }
        unsub = onAuthStateChanged(h.auth, (u) => {
          const v = u ? (u.email ?? "") : null;
          writeHint(u ? v || "account" : null);
          setWho(u ? v || "account" : null);
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);
  return who;
}

export function SiteHeader() {
  const path = usePathname();
  const who = useSignedInAs();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const initial = who && who !== "account" ? who[0].toUpperCase() : "";
  const account =
    who === undefined ? null : who ? (
      <Link className="nav-account" href="/play/#account" title={who === "account" ? "Signed in" : `Signed in as ${who}`} data-testid="nav-account">
        <span className="avatar" aria-hidden="true">
          {initial || "✓"}
        </span>
        My account
      </Link>
    ) : (
      <Link href="/play/?signin=1" data-testid="nav-signin">
        Sign in
      </Link>
    );

  return (
    <header className="site-header">
      <div className="wrap site-header-row">
        <Link className="brand" href="/">
          <img src="/icon.svg" alt="" width={28} height={28} />
          Amblyotetris
        </Link>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="sr-only">Menu</span>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
        <nav id="main-nav" className={`nav${open ? " open" : ""}`} aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
          <span className="nav-sep" aria-hidden="true" />
          {account}
          <Link className="btn btn-primary btn-sm" href="/play/">
            Play
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap site-footer-row">
        <div>
          <strong>Amblyotetris</strong>
          <p>Tetris for red/cyan glasses.</p>
        </div>
        <nav aria-label="Footer">
          <Link href="/play/">Play</Link>
          <Link href="/about/">About the game</Link>
          <Link href="/tests/">Eye tests</Link>
          <Link href="/#research">Research</Link>
          <Link href="/contact/">Contact</Link>
        </nav>
      </div>
    </footer>
  );
}
