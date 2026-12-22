import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { startAttempt } from "@/lib/quiz";
export async function POST(request:Request){const user=await sessionUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});try{await ensureSchema();const body=await request.json();const result=await startAttempt(user.id,body.chapter_ids||[],body.settings||{});return NextResponse.json(result)}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Unable to start practice"},{status:400})}}
