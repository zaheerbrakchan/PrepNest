import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { submitAttempt } from "@/lib/quiz";
export async function POST(_request:Request,{params}:{params:Promise<{id:string}>}){const user=await sessionUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});try{await ensureSchema();const {id}=await params;const attempt=await submitAttempt(user.id,id);return NextResponse.json({id:attempt.id,status:attempt.status})}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Could not submit attempt"},{status:400})}}
