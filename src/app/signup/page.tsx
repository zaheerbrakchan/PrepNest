import { AuthCard } from "@/components/auth-card";
import { signupAllowed } from "@/lib/admin-seed";

export default function SignupPage() {
  return <AuthCard initial="signup" allowSignup={signupAllowed()} />;
}
