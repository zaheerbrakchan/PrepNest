"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, FileCheck2, LockKeyhole, Mail, ShieldCheck, Target, User } from "lucide-react";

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
    <main className="pn-auth pn-auth-split">
      <section className="pn-auth-panel">
        <Link href="/" className="pn-auth-logo pn-auth-panel-logo">
          <span className="pn-auth-mark">P</span>
          <span>PrepNest</span>
        </Link>
        <div className="pn-auth-card">
          {allowSignup && (
            <div className="pn-auth-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={!signup} className={!signup ? "on" : ""} onClick={() => switchTo("login")}>
                Sign in
              </button>
              <button type="button" role="tab" aria-selected={signup} className={signup ? "on" : ""} onClick={() => switchTo("signup")}>
                Create account
              </button>
            </div>
          )}
          <p className="pn-kicker">{signup ? "Join free" : "Welcome back"}</p>
          <h2>{signup ? "Start your preparation." : "Let’s get back to it."}</h2>
          <p className="pn-auth-sub">{signup ? "Create your account. It takes a minute." : "Sign in to continue your preparation."}</p>
          <form onSubmit={submit} className="pn-auth-form">
            {signup && (
              <label>
                Your name
                <span className="pn-auth-input">
                  <User size={17} />
                  <input
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={60}
                    placeholder="e.g. Asha"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </span>
              </label>
            )}
            <label>
              Email address
              <span className="pn-auth-input">
                <Mail size={17} />
                <input type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </span>
            </label>
            <label>
              Password
              <span className="pn-auth-input">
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
              </span>
            </label>
            {signup && (
              <label>
                Password again
                <span className="pn-auth-input">
                  <LockKeyhole size={17} />
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={72}
                    placeholder="Type it once more"
                    value={again}
                    onChange={(e) => setAgain(e.target.value)}
                  />
                </span>
              </label>
            )}
            {error && (
              <div role="alert" className="pn-auth-error">
                {error}
              </div>
            )}
            <button disabled={busy} className="pn-btn pn-btn-primary pn-auth-submit">
              {busy ? (signup ? "Creating your account…" : "Signing in…") : signup ? "Create account" : "Sign in"}
              <ArrowRight size={17} />
            </button>
          </form>
          <p className="pn-auth-help">
            {signup ? (
              <>
                Already have an account?{" "}
                <button type="button" className="pn-auth-link" onClick={() => switchTo("login")}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                <Link href="/reset-password" className="pn-auth-link">
                  Forgot your password?
                </Link>
                {allowSignup && (
                  <>
                    <br />
                    New here?{" "}
                    <button type="button" className="pn-auth-link" onClick={() => switchTo("signup")}>
                      Create an account
                    </button>
                  </>
                )}
              </>
            )}
          </p>
        </div>
        <p className="pn-auth-note">
          <ShieldCheck size={14} /> Your progress is private to your account.
        </p>
      </section>

      <section className="pn-auth-story">
        <Link href="/" className="pn-auth-logo pn-auth-story-logo">
          <span className="pn-auth-mark">P</span>
          <span>PrepNest</span>
        </Link>
        <div className="pn-auth-story-body">
          <h1>
            Small steps.
            <br />
            <span>Strong results.</span>
          </h1>
          <p className="pn-auth-lead">Learn topic by topic, practise with full solutions, take full mock tests and see exactly where to improve.</p>
          <ul className="pn-auth-points">
            <li>
              <span>
                <BookOpen size={16} />
              </span>{" "}
              Short lessons, shortcuts and solved examples
            </li>
            <li>
              <span>
                <FileCheck2 size={16} />
              </span>{" "}
              Full mock tests in the real exam pattern
            </li>
            <li>
              <span>
                <Target size={16} />
              </span>{" "}
              A revision plan built from your own mistakes
            </li>
          </ul>
        </div>
        <span className="pn-auth-foot">A little progress, every day.</span>
      </section>
    </main>
  );
}
