"use client";
import { useState } from "react";
import type { User } from "firebase/auth";
import type { TrialStatus } from "@/lib/trial";
import { trialLabel } from "@/lib/trial";

export type AuthAvailability = "loading" | "ready" | "unavailable";

interface Props {
  availability: AuthAvailability;
  user: User | null;
  trial: TrialStatus | null;
  busy: boolean;
  error: string | null;
  linkSentTo: string | null;
  needsEmailConfirm: boolean;
  onGoogle: () => void;
  onSendLink: (email: string) => void;
  onConfirmLink: (email: string) => void;
  onSignOut: () => void;
  onShowPlans: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AccountPanel(p: Props) {
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const valid = EMAIL_RE.test(email.trim());

  if (p.availability === "unavailable") {
    return (
      <section className="panel" id="account" aria-labelledby="account-title" data-testid="account">
        <h2 id="account-title">Save your progress</h2>
        <p className="muted">Sign-in is not available on this address. Free play works as normal.</p>
      </section>
    );
  }

  if (p.user) {
    return (
      <section className="panel" id="account" aria-labelledby="account-title" data-testid="account">
        <h2 id="account-title">Your account</h2>
        <p className="muted" data-testid="account-email">
          Signed in as {p.user.email ?? "your account"}
        </p>
        {p.trial && (
          <p style={{ marginTop: 12 }}>
            <span className={`badge${p.trial.state === "expired" ? " warn" : ""}`} data-testid="trial-badge">
              {trialLabel(p.trial)}
            </span>
          </p>
        )}
        <div className="actions">
          {p.trial?.state === "expired" && (
            <button type="button" className="btn btn-secondary" onClick={p.onShowPlans}>
              See plan options
            </button>
          )}
          <button type="button" className="btn btn-quiet" onClick={p.onSignOut}>
            Sign out
          </button>
        </div>
      </section>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    if (p.needsEmailConfirm) p.onConfirmLink(email.trim());
    else p.onSendLink(email.trim());
  };

  return (
    <section className="panel" id="account" aria-labelledby="account-title" data-testid="account">
      <h2 id="account-title">{p.needsEmailConfirm ? "Finish signing in" : "Adaptive training, free for 7 days"}</h2>
      {!p.needsEmailConfirm && (
        <p className="muted">Sign in and every round tunes the next one. Progress is saved to your account. No card needed.</p>
      )}
      {!p.needsEmailConfirm && (
        <>
          <div className="actions" style={{ marginTop: 16 }}>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={p.onGoogle}
              disabled={p.busy || p.availability === "loading"}
              data-testid="google-signin"
            >
              Continue with Google
            </button>
          </div>
          <div className="divider">or</div>
        </>
      )}
      {p.linkSentTo && !p.needsEmailConfirm ? (
        <p className="notice" data-testid="link-sent">
          Sign-in link sent to <strong>{p.linkSentTo}</strong>. Open it on this device to finish.
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="form-row">
            <label htmlFor="email">{p.needsEmailConfirm ? "Confirm the email address the link was sent to" : "Email"}</label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched(true)}
              aria-invalid={touched && !valid}
              aria-describedby={touched && !valid ? "email-error" : undefined}
            />
            {touched && !valid && email.length > 0 && (
              <p className="error" id="email-error" style={{ marginTop: 0 }}>
                Enter a full email address, like name@example.com.
              </p>
            )}
            <button
              type="submit"
              className="btn btn-secondary btn-block"
              disabled={p.busy || p.availability === "loading"}
              data-testid="email-submit"
            >
              {p.needsEmailConfirm ? "Finish signing in" : "Email me a sign-in link"}
            </button>
          </div>
        </form>
      )}
      {p.error && (
        <p className="error" role="alert">
          {p.error}
        </p>
      )}
    </section>
  );
}
