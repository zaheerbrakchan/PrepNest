import { notFound, redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { quizSession } from "@/lib/quiz";
import { QuizRunner } from "@/components/quiz-runner";
export const instant = false;

export default async function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  let data;
  try {
    data = await quizSession(user.id, id);
  } catch {
    notFound();
  }
  if (data.expired) redirect(`/history/${id}`);
  // A new key per mock section gives each section a fresh runner (its own timer and questions).
  const s = data as { current_section?: number };
  return <QuizRunner key={`${id}-${s.current_section ?? 0}`} session={data as never} />;
}
