import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { submitAttempt } from "@/lib/quiz";
import { syncTopicProgress } from "@/lib/topic-progress";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const times = body && typeof body.times === "object" ? (body.times as Record<string, number>) : undefined;
    const attempt = await submitAttempt(user.id, id, times);
    // Review and retry sets revisit finished work; they do not change topic progress.
    if (attempt.kind === "practice" && !attempt.settings?.review && attempt.chapter_ids?.length <= 5)
      for (const chapterId of attempt.chapter_ids as string[]) await syncTopicProgress(user.id, chapterId);
    return NextResponse.json({ id: attempt.id, status: attempt.status });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not submit attempt" }, { status: 400 });
  }
}
