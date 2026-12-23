import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AppShell } from "@/components/app-shell";
import { PracticeSetup } from "@/components/practice-setup";
export const instant = false;

export default async function PracticePage({ params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await params;
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const { rows } = await db.query(
    `select c.title,
       count(q.id) filter(where q.difficulty='easy')::int easy, count(q.id) filter(where q.difficulty='medium')::int medium,
       count(q.id) filter(where q.difficulty='hard')::int hard, count(q.id) filter(where q.source_type='ai_generated')::int ai
     from prepnest.chapters c left join prepnest.questions q on q.chapter_id=c.id and q.published and q.source_type<>'pyq'
     where c.id=$1 and c.published group by c.id`,
    [chapterId],
  );
  if (!rows[0]) redirect("/subjects");
  const r = rows[0];
  return (
    <AppShell user={user} active="learn">
      <Link href={`/chapters/${chapterId}`} className="pn-back">
        <ArrowLeft size={15} /> Back to topic
      </Link>
      <PracticeSetup chapterId={chapterId} title={r.title} counts={{ easy: r.easy, medium: r.medium, hard: r.hard, ai: r.ai }} />
    </AppShell>
  );
}
