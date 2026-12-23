import { redirect } from "next/navigation";

// The admin account is created automatically on start (see src/lib/admin-seed.ts), so there is no setup page.
export default function SetupPage() {
  redirect("/login");
}
