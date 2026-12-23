import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { advanceSection } from "@/lib/quiz";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const times = body && typeof body.times === "object" ? (body.times as Record<string, number>) : undefined;
    const result = await advanceSection(user.id, id, Number(body.from), times);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not move to the next section" }, { status: 400 });
  }
}
