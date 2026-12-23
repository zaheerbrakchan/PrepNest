import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AiError, coachAdvice, reserveAi } from "@/lib/ai";
import { mockMistakes, weaknessReport } from "@/lib/revision";
import { examKey } from "@/lib/mock-plan";

type Option = { id: string; text: string };

export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const exam = examKey((await request.json().catch(() => ({}))).exam);
    const r = await weaknessReport(user.id, exam);
    if (!r.mocks.length) throw new AiError("Take a mock test first, then the coach can read your results.");
    const mistakes = (await mockMistakes(user.id, r.weak.map((w) => w.slug), 8, exam)).filter((m) => m.prompt.length < 600);
    const summary = [
      `Mock tests taken: ${r.mocksTaken}. Latest scores: ${r.mocks.map((m) => `${m.score.toFixed(1)}/${m.max}`).join(", ")}.`,
      `Section averages: ${r.sections.map((s) => `${s.name} ${s.pct}%`).join(", ")}.`,
      `Weakest topics:`,
      ...r.weak.map(
        (w) =>
          `- ${w.title} (${w.subject}): ${w.correct}/${w.total} correct, ${w.wrong} wrong, ${w.skipped} skipped, about ${w.avgSeconds}s per question` +
          (w.trend ? `; accuracy earlier ${w.trend.earlier}% → latest mock ${w.trend.latest}%` : "") +
          `; practice sets since last mock: ${w.practisedSince.sets}.`,
      ),
      `Sample mistakes:`,
      ...mistakes.map((m) => {
        const opts = (m.options as Option[]).map((o) => `${o.id}) ${o.text}`).join(" | ");
        return `- [${m.topic}] ${m.prompt.replace(/\s+/g, " ").slice(0, 300)} | options: ${opts} | correct: ${m.answer}`;
      }),
    ].join("\n");
    await reserveAi(user.id, "coach", "revision");
    const answer = await coachAdvice(summary);
    return NextResponse.json({ answer });
  } catch (e) {
    const status = e instanceof AiError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "The coach couldn't answer" }, { status });
  }
}
