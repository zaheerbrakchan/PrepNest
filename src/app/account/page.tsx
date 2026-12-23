import { redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AppShell } from "@/components/app-shell";
import { PasswordForm } from "@/components/password-form";
export const instant = false;

export default async function AccountPage() {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  return (
    <AppShell user={user} active="account">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">Account</p>
          <h1>{user.display_name}</h1>
          <p className="pn-sub">
            Signed in as {user.email}
          </p>
        </div>
      </header>
      {user.must_change_password && (
        <p className="pn-note">
          Welcome! This account was created with a default password. Choose your own password to continue.
        </p>
      )}
      <PasswordForm />
      {user.role === "learner" && <p className="pn-muted pn-small">Forgot your password? Ask your admin to set a new one for you.</p>}
    </AppShell>
  );
}
