import { redirect } from "next/navigation";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AdminManager } from "@/components/admin-manager";
import { AddMemberForm } from "@/components/add-member-form";
import { AppShell } from "@/components/app-shell";
import { AdminUsers, type AdminUserRow } from "@/components/admin-users";
export const instant = false;

export default async function AdminPage() {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  const [{ rows: subjects }, { rows: chapters }, { rows: members }] = await Promise.all([
    db.query("select id,name,slug,description,color,published from prepnest.subjects order by position"),
    db.query(
      "select c.id,c.subject_id,c.title,c.description,c.lesson,c.day_number,c.estimated_minutes,c.published,count(q.id)::int as question_count from prepnest.chapters c left join prepnest.questions q on q.chapter_id=c.id group by c.id order by c.position",
    ),
    db.query(
      `select p.id,p.display_name,p.email,p.role,p.created_at,
         (select max(coalesce(a.submitted_at,a.started_at)) from prepnest.quiz_attempts a where a.user_id=p.id) last_active,
         (select count(*)::int from prepnest.chapter_progress cp where cp.user_id=p.id and cp.status='completed') topics,
         coalesce((select sum(a.correct_count+a.incorrect_count)::int from prepnest.quiz_attempts a where a.user_id=p.id and a.status<>'in_progress'),0) answered,
         (select round(100.0*sum(a.correct_count)/nullif(sum(a.correct_count+a.incorrect_count),0))::int from prepnest.quiz_attempts a where a.user_id=p.id and a.status<>'in_progress') accuracy
       from prepnest.profiles p order by (p.role='admin') desc, p.created_at`,
    ),
  ]);
  const list = subjects.map((s) => ({
    ...s,
    chapters: chapters.filter((c) => c.subject_id === s.id).map((c) => ({ ...c, questions: Array.from({ length: c.question_count }, (_, i) => ({ id: String(i) })) })),
  }));
  return (
    <AppShell user={user} active="admin">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">Admin · only you can see this</p>
          <h1>Admin</h1>
          <p className="pn-sub">Add your friends as learners, manage their accounts, and edit the study content.</p>
        </div>
      </header>
      <AddMemberForm />
      <AdminUsers users={members as AdminUserRow[]} />
      <AdminManager initial={list} />
    </AppShell>
  );
}
