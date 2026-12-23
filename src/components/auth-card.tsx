"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, Mail, Sparkles, User } from "lucide-react";

type Mode = "login" | "signup";

/** Sign in, or create a learner account (the only kind anyone can create). */
export function AuthCard({ initial, allowSignup }: { initial: Mode; allowSignup: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(allowSignup ? initial : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signup = mode === "signup";

  function switchTo(next: Mode) {
    setMode(next);
    setError("");
    window.history.replaceState(null, "", next === "signup" ? "/signup" : "/login");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (signup && password !== again) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      const response = await fetch(signup ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(signup ? { display_name: name, email, password } : { email, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || (signup ? "Couldn't create the account." : "Unable to sign in."));
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <main className="login-layout">
      <section className="login-story">
        <Link href="/" className="brand">
          <span className="brand-mark">p</span> prepnest
        </Link>
        <div className="story-content">
          <div className="eyebrow">
            <Sparkles size={15} /> J&amp;K BANK PO · LADAKH SSB
          </div>
          <h1>
            Small steps.
            <br />
            <em>Strong results.</em>
          </h1>
          <p>Learn topic by topic, practise with full solutions, take full mock tests and see exactly where to improve.</p>
          <div className="story-note">
            <span className="note-icon">✳</span>
            <span>
              <b>Your progress is private</b>
              <small>Only you see your scores and history.</small>
            </span>
          </div>
        </div>
        <span className="story-footer">A little progress, every day.</span>
      </section>
      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="mobile-brand">
            <Link href="/" className="brand">
              <span className="brand-mark">p</span> prepnest
            </Link>
          </div>
          {allowSignup && (
            <div className="auth-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={!signup} className={!signup ? "on" : ""} onClick={() => switchTo("login")}>
                Sign in
              </button>
              <button type="button" role="tab" aria-selected={signup} className={signup ? "on" : ""} onClick={() => switchTo("signup")}>
                Create account
              </button>
            </div>
          )}
          <span className="form-kicker">{signup ? "JOIN FREE" : "WELCOME BACK"}</span>
          <h2>{signup ? "Start your preparation." : "Let’s get back to it."}</h2>
          <p className="form-subtitle">{signup ? "Create your account. It takes a minute." : "Sign in to continue your preparation."}</p>
          <form onSubmit={submit} className="login-form">
            {signup && (
              <label>
                Your name
                <div className="input-wrap">
                  <User size={17} />
                  <input autoComplete="name" required minLength={2} maxLength={60} placeholder="e.g. Asha" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
              </label>
            )}
            <label>
              Email address
              <div className="input-wrap">
                <Mail size={17} />
                <input type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </label>
            <label>
              Password
              <div className="input-wrap">
                <LockKeyhole size={17} />
                <input
                  type="password"
                  autoComplete={signup ? "new-password" : "current-password"}
                  required
                  minLength={signup ? 8 : undefined}
                  maxLength={72}
                  placeholder={signup ? "At least 8 characters" : "Enter your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </label>
            {signup && (
              <label>
                Password again
                <div className="input-wrap">
                  <LockKeyhole size={17} />
                  <input type="password" autoComplete="new-password" required minLength={8} maxLength={72} placeholder="Type it once more" value={again} onChange={(e) => setAgain(e.target.value)} />
                </div>
              </label>
            )}
            {error && (
              <div role="alert" className="form-error">
                {error}
              </div>
            )}
            <button disabled={busy} className="primary-button">
              {busy ? (signup ? "Creating your account…" : "Signing in…") : signup ? "Create account" : "Sign in"}
              <ArrowRight size={17} />
            </button>
          </form>
          <p className="login-help">
            {signup ? (
              <>
                Already have an account?{" "}
                <button type="button" className="text-link auth-link" onClick={() => switchTo("login")}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                <Link href="/reset-password" className="text-link reset-link">
                  Forgot your password?
                </Link>
                {allowSignup && (
                  <>
                    <br />
                    New here?{" "}
                    <button type="button" className="text-link auth-link" onClick={() => switchTo("signup")}>
                      Create an account
                    </button>
                  </>
                )}
              </>
            )}
          </p>
          <p className="privacy-note">Your preparation history is private to your account.</p>
        </div>
      </section>
    </main>
  );
}
