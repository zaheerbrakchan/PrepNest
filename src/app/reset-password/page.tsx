import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";

export default function ResetPasswordPage() {
  return (
    <main className="pn-auth">
      <div className="pn-auth-glow" aria-hidden />
      <div className="pn-auth-wrap">
        <Link href="/login" className="pn-auth-logo">
          <span className="pn-auth-mark">P</span>
          <span>PrepNest</span>
        </Link>
        <section className="pn-auth-card">
          <span className="pn-auth-reset-icon">
            <KeyRound size={22} />
          </span>
          <p className="pn-kicker">Account access</p>
          <h2>Forgot your password?</h2>
          <p className="pn-auth-sub">Ask the PrepNest admin to set a new password for you. They can do it from the Admin page in a few seconds.</p>
          <p className="pn-auth-sub">After you sign in, you can change it yourself anytime: click your name at the bottom of the menu, then Account.</p>
          <Link href="/login" className="pn-btn pn-btn-primary pn-auth-submit">
            <ArrowLeft size={15} /> Back to sign in
          </Link>
        </section>
      </div>
    </main>
  );
}
