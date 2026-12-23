import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db, ensureSchema } from "@/lib/db";
import { setSession, type LocalUser } from "@/lib/local-auth";
import { signupAllowed } from "@/lib/admin-seed";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** Anyone can create an account; it is always a learner account. Signs the new learner in straight away. */
export async function POST(request: Request) {
  if (!signupAllowed()) return NextResponse.json({ error: "New sign-ups are closed. Ask the admin to add you." }, { status: 403 });
  try {
    await ensureSchema();
    const body = await request.json().catch(() => ({}));
    const name = String(body.display_name || "").trim().replace(/\s+/g, " ");
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (name.length < 2 || name.length > 60) throw new Error("Enter your name (2–60 characters).");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw new Error("Enter a valid email address.");
    if (password.length < 8 || password.length > 72) throw new Error("Choose a password with 8–72 characters.");
    const wait = rateLimit(`signup:${clientIp(request)}`, 5, 3600);
    if (wait) return NextResponse.json({ error: `Too many new accounts from this network. Try again in ${Math.ceil(wait / 60)} minute(s).` }, { status: 429 });
    const { rows } = await db.query(
      "insert into prepnest.profiles(email,display_name,role,password_hash) values($1,$2,'learner',$3) on conflict(email) do nothing returning id,email,display_name,role",
      [email, name, await bcrypt.hash(password, 12)],
    );
    if (!rows.length) throw new Error("An account with this email already exists. Sign in instead.");
    await setSession(rows[0] as LocalUser);
    const response = NextResponse.json({ ok: true });
    return response;
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't create the account." }, { status: 400 });
  }
}
