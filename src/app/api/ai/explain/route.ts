import { NextResponse } from "next/server";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AiError, explainSimpler, reserveAi } from "@/lib/ai";
import type { Lesson } from "@/lib/content";

type Option = { id: string; text: string };

async function questionContext(userId: string, attemptId: string, position: number) {
  const { rows } = await db.query(
    `select i.*,coalesce(c.slug,i.topic) topic_slug from prepnest.quiz_attempt_items i join prepnest.quiz_attempts a on a.id=i.attempt_id
     left join prepnest.questions qq on qq.id=i.question_id left join prepnest.chapters c on c.id=qq.chapter_id
     where i.attempt_id=$1 and i.position=$2 and a.user_id=$3 and a.status<>'in_progress'`,
    [attemptId, position, userId],
  );
  const q = rows[0];
  if (!q) throw new AiError("Question not found.", 404);
  const options = (q.options as Option[]).map((o) => `${o.id}) ${o.text}`).join("\n");
  const mine = q.user_answer ? `The learner chose ${q.user_answer}.` : "The learner did not answer.";
  return {
    ref: `${attemptId}:${position}`,
    slug: (q.topic_slug as string) ?? "",
    text: `${q.passage ? `Passage/data:\n${q.passage}\n\n` : ""}Question: ${q.prompt}\nOptions:\n${options}\nCorrect answer: ${q.correct_answer}. ${mine}
Existing explanation: ${q.explanation}\nExisting steps:\n${(q.solution_steps as string[]).join("\n")}${q.shortcut ? `\nShortcut: ${q.shortcut}` : ""}`,
  };
}

async function topicContext(chapterId: string, section: string) {
  const { rows } = await db.query(
    "select c.title,c.slug,c.lesson,s.name subject from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id where c.id=$1",
    [chapterId],
  );
  const c = rows[0];
  if (!c) throw new AiError("Topic not found.", 404);
  const l = c.lesson as Lesson;
  const parts: Record<string, string> = {
    understand: [...(l.what_is_it ?? []), ...(l.key_concepts ?? []).map((k) => `${k.title}: ${k.body}`)].join("\n"),
    shortcuts: [...(l.shortcuts ?? []).map((k) => `${k.title}: ${k.trick} e.g. ${k.example}`), ...(l.question_patterns ?? []).map((p) => `${p.name}: ${p.approach}`)].join("\n"),
  };
  return {
    ref: `${chapterId}:${section}`,
    slug: c.slug as string,
    text: `Topic: ${c.title} (${c.subject}).\nWhat the lesson currently says:\n${parts[section] ?? parts.understand}`,
  };
}

export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json();
    const ask = String(body.request || "").slice(0, 500);
    const ctx =
      body.kind === "question"
        ? await questionContext(user.id, String(body.attemptId), Number(body.position))
        : await topicContext(String(body.chapterId), String(body.section || "understand"));
    // Only a usage record is kept (for the daily limit and tracking). The AI's answer itself is not saved.
    await reserveAi(user.id, body.kind === "question" ? "question" : "topic", ctx.ref, ask || null);
    const { text, diagram } = await explainSimpler(ctx.text, ask, ctx.slug);
    return NextResponse.json({ answer: text, diagram });
  } catch (e) {
    const status = e instanceof AiError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't get an explanation" }, { status });
  }
}
