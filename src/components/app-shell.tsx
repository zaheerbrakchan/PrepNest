import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BookOpen, Clock3, FileCheck2, LayoutDashboard, ShieldCheck, Target, Trophy } from "lucide-react";
import type { LocalUser } from "@/lib/local-auth";
import { SignOutButton } from "@/components/sign-out-button";
import { ExamSwitch } from "@/components/exam-switch";
import { ThemeToggle } from "@/components/theme-toggle";
import { currentExam, examMenu, examTitle } from "@/lib/exam";

const NAV = [
  { key: "home", href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { key: "learn", href: "/subjects", label: "Learn", icon: BookOpen },
  { key: "mocks", href: "/mocks", label: "Mock tests", icon: FileCheck2 },
  { key: "revision", href: "/revision", label: "Revision", icon: Target },
  { key: "history", href: "/history", label: "My results", icon: Clock3 },
];

export async function AppShell({ user, active, children }: { user: LocalUser; active: string; children: ReactNode }) {
  // An account created with a default password must choose its own before using the app.
  if (user.must_change_password && active !== "account") redirect("/account");
  const exam = await currentExam();
  const name = user.display_name || user.email.split("@")[0];
  const items =
    user.role === "admin"
      ? [...NAV, { key: "leaderboard", href: "/leaderboard", label: "Learners", icon: Trophy }, { key: "admin", href: "/admin", label: "Admin", icon: ShieldCheck }]
      : NAV;
  return (
    <div className="pn-shell">
      <aside className="pn-sidebar">
        <Link href="/dashboard" className="pn-brand">
          <span className="pn-brand-mark">P</span>
          <span>
            PrepNest<small>{examTitle(exam).full}</small>
          </span>
        </Link>
        <nav className="pn-nav">
          {items.map(({ key, href, label, icon: Icon }) => (
            <Link key={key} href={href} className={`pn-nav-item ${active === key ? "active" : ""}`}>
              <Icon size={18} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="pn-profile">
          <Link href="/account" className="pn-profile-link" title="Account and password">
            <span className="pn-avatar">{name.slice(0, 1).toUpperCase()}</span>
            <span className="pn-profile-name">
              <b>{name}</b>
            </span>
          </Link>
          <SignOutButton />
        </div>
      </aside>
      <main className="pn-main">
        <div className="pn-topbar">
          <ThemeToggle />
          <ExamSwitch exam={exam} families={examMenu()} />
        </div>
        {children}
      </main>
    </div>
  );
}
