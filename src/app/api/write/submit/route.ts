import { NextResponse } from "next/server";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { syncTopicProgress } from "@/lib/topic-progress";
import { AiError, aiEnabled, gradeWriting, reserveAi } from "@/lib/ai";

export const maxDuration = 120;

/**
 * Saves the learner's own answer (with words and time, for their history) and, when AI is on, marks it.
 * Only the score is kept; the AI's feedback is shown once and not stored.
 */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json();
    const answer = String(body.answer || "").slice(0, 12000);
    const words = answer.trim() ? answer.trim().split(/\s+/).length : 0;
    const { rows } = await db.query("select id,chapter_id,kind,prompt,passage,word_limit,marks,model_answer,points from prepnest.writing_tasks where id=$1", [String(body.taskId)]);
    const task = rows[0];
    if (!task) throw new Error("Writing task not found");
    const { rows: saved } = await db.query(
      "insert into prepnest.writing_attempts(user_id,task_id,answer,words,seconds,max_score) values($1,$2,$3,$4,$5,$6) returning id",
      [user.id, task.id, answer, words, Math.max(0, Math.min(Number(body.seconds) || 0, 3 * 3600)), task.marks],
    );
    if (task.chapter_id && words > 0) await syncTopicProgress(user.id, task.chapter_id);
    let feedback = null;
    let aiError = "";
    if (words >= 20 && aiEnabled()) {
      try {
        await reserveAi(user.id, "writing", task.id);
        feedback = await gradeWriting({ ...task, points: task.points as string[] }, answer);
        if (feedback) {
          await db.query("update prepnest.writing_attempts set score=$2 where id=$1", [saved[0].id, feedback.score]);
        }
      } catch (e) {
        aiError = e instanceof AiError ? e.message : "This answer couldn't be marked.";
      }
    }
    return NextResponse.json({ words, feedback, aiError, model_answer: task.model_answer, points: task.points, marks: task.marks });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't save your answer" }, { status: 400 });
  }
}
