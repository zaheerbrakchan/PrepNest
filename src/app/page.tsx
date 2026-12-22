import { redirect } from "next/navigation";
import { sessionUser } from "@/lib/local-auth";
export const instant = false;

export default async function Home() {
  const user = await sessionUser();
  redirect(user ? "/dashboard" : "/login");
}
