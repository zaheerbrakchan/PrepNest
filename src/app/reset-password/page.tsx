import Link from "next/link";

export default function ResetPasswordPage() {
  return (
    <main className="reset-screen">
      <section className="reset-card">
        <Link className="brand" href="/login">
          <span className="brand-mark">p</span> prepnest
        </Link>
        <div className="eyebrow muted-eyebrow">ACCOUNT ACCESS</div>
        <h1>Forgot your password?</h1>
        <p>Ask the PrepNest admin to set a new password for you. They can do it from the Admin page in a few seconds.</p>
        <p>After you sign in, you can change it yourself anytime: click your name at the bottom of the menu, then Account.</p>
        <p className="recovery-back">
          <Link href="/login">Back to sign in</Link>
        </p>
      </section>
    </main>
  );
}
