import { AuthCard } from "@/components/auth-card";
import { signupAllowed } from "@/lib/admin-seed";

export default function LoginPage() {
  return <AuthCard initial="login" allowSignup={signupAllowed()} />;
}
