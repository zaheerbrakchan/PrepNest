"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, Mail, Sparkles } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response=await fetch("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Unable to sign in.");
      router.replace(new URLSearchParams(window.location.search).get("next") || "/dashboard"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }

  return <main className="login-layout">
    <section className="login-story">
      <Link href="/" className="brand"><span className="brand-mark">p</span> prepnest</Link>
      <div className="story-content"><div className="eyebrow"><Sparkles size={15}/> YOUR PREPARATION, IN FOCUS</div><h1>Small steps.<br/><em>Strong results.</em></h1><p>A calmer space to learn, practise and see how far you’ve come.</p>
        <div className="story-note"><span className="note-icon">✳</span><span><b>Make today count</b><small>Your next focused session is one sign-in away.</small></span></div>
      </div><span className="story-footer">A little progress, every day.</span>
    </section>
    <section className="login-panel"><div className="login-form-wrap"><div className="mobile-brand"><Link href="/" className="brand"><span className="brand-mark">p</span> prepnest</Link></div><span className="form-kicker">WELCOME BACK</span><h2>Let’s get back to it.</h2><p className="form-subtitle">Sign in to continue your preparation.</p>
      <form onSubmit={signIn} className="login-form"><label>Email address<div className="input-wrap"><Mail size={17}/><input type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></div></label><label>Password<div className="input-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="current-password" required placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)}/></div></label>
        {error && <div role="alert" className="form-error">{error}</div>}<button disabled={busy} className="primary-button">{busy ? "Signing in…" : "Sign in"}<ArrowRight size={17}/></button></form>
      <p className="login-help"><Link href="/setup" className="text-link reset-link">First time here? Create the local owner account.</Link><br/>Need an account? Ask your PrepNest administrator.</p><p className="privacy-note">Your preparation history is private to your account.</p>
    </div></section>
  </main>;
}
