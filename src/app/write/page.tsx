import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { aiEnabled } from "@/lib/ai";
import { AppShell } from "@/components/app-shell";
import { WritingTest } from "@/components/writing-test";
export const instant = false;

/** Descriptive writing: one practice task, or a full descriptive paper (essay + comprehension) on one timer. */
export default async function WritePage({ searchParams }: { searchParams: Promise<{ tasks?: string; minutes?: string }> }) {
  const sp = await searchParams;
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const ids = String(sp.tasks || "")
    .split(",")
    .filter((x) => /^[0-9a-f-]{36}$/.test(x))
    .slice(0, 4);
  if (!ids.length) notFound();
  const { rows } = await db.query(
    "select id,kind,prompt,passage,word_limit,minutes,marks,chapter_id,mock_no from prepnest.writing_tasks where id=any($1::uuid[]) order by mock_no nulls first,position",
    [ids],
  );
  if (!rows.length) notFound();
  const minutes = Math.min(Math.max(Number(sp.minutes) || rows.reduce((n, t) => n + t.minutes, 0), 5), 60);
  const back = rows[0].chapter_id ? { href: `/chapters/${rows[0].chapter_id}`, label: "Back to the topic" } : { href: "/mocks", label: "Mains mock tests" };
  return (
    <AppShell user={user} active={rows[0].mock_no ? "mocks" : "learn"}>
      <Link href={back.href} className="pn-back">
        <ArrowLeft size={15} /> {back.label}
      </Link>
      <WritingTest
        title={rows[0].mock_no ? `Descriptive paper ${rows[0].mock_no}` : "Writing practice"}
        tasks={rows.map((t) => ({ id: t.id, kind: t.kind, prompt: t.prompt, passage: t.passage, word_limit: t.word_limit, marks: t.marks }))}
        minutes={minutes}
        aiEnabled={aiEnabled()}
      />
    </AppShell>
  );
}
