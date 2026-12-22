import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { quizSession } from "@/lib/quiz";
import { QuizRunner } from "@/components/quiz-runner";
export const instant=false;
export default async function QuizPage({params}:{params:Promise<{id:string}>}){const {id}=await params;await ensureSchema();const user=await sessionUser();if(!user)redirect("/login");let data;try{data=await quizSession(user.id,id)}catch{notFound()}if(data.expired)redirect(`/history/${id}`);return <QuizRunner session={data as never}/>}
