import Link from "next/link";
import { redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { leaderboard } from "@/lib/stats";
import { AppShell } from "@/components/app-shell";
export const instant = false;

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period: raw } = await searchParams;
  const period = raw === "all" ? "all" : "week";
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  const rows = await leaderboard(period);
  const top = rows.slice(0, 3);
  return (
    <AppShell user={user} active="leaderboard">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">Admin · only you can see this</p>
          <h1>Learner progress 🏆</h1>
          <p className="pn-sub">How everyone is doing. 10 points per correct answer, 25 per topic completed, and 5 per streak day. Learners only ever see their own progress.</p>
        </div>
        <div className="pn-tabs">
          <Link href="/leaderboard?period=week" className={period === "week" ? "on" : ""}>This week</Link>
          <Link href="/leaderboard?period=all" className={period === "all" ? "on" : ""}>All time</Link>
        </div>
      </header>
      {top.length > 0 && (
        <div className="pn-podium">
          {[top[1], top[0], top[2]].map((r, i) =>
            r ? (
              <div key={r.id} className={`pn-podium-step p${[2, 1, 3][i]} ${r.id === user.id ? "me" : ""}`}>
                <span className="pn-podium-medal">{["🥈", "🥇", "🥉"][i]}</span>
                <span className="pn-avatar lg">{r.display_name.slice(0, 1).toUpperCase()}</span>
                <b>{r.display_name}</b>
                <small>{r.points} pts</small>
                <div className="pn-podium-block">{[2, 1, 3][i]}</div>
              </div>
            ) : (
              <div key={i} />
            ),
          )}
        </div>
      )}
      <div className="pn-card pn-table-card">
        <table className="pn-table">
          <thead>
            <tr><th>#</th><th>Name</th><th>Points</th><th>Correct</th><th>Accuracy</th><th>Topics</th><th>Sets</th><th>Streak</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={r.id === user.id ? "me" : ""}>
                <td>{i + 1}</td>
                <td><b>{r.display_name}</b>{r.id === user.id && <span className="pn-pill">you</span>}</td>
                <td><b>{r.points}</b></td>
                <td>{r.correct}/{r.attempted}</td>
                <td>{r.attempted ? `${r.accuracy}%` : "—"}</td>
                <td>{r.topics}</td>
                <td>{r.sets}</td>
                <td>{r.streak ? `🔥 ${r.streak}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length < 2 && <p className="pn-muted pn-center">Add learners from the Admin page to see their progress here.</p>}
    </AppShell>
  );
}
