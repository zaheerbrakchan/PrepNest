import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { quizSession } from "@/lib/quiz";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){const user=await sessionUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});try{await ensureSchema();const {id}=await params;return NextResponse.json(await quizSession(user.id,id))}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Attempt unavailable"},{status:400})}}
