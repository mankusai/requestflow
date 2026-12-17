import { AuthForm } from "@/components/forms/auth-form";

interface LoginPageProps {
  searchParams: Promise<{ redirect?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { redirect: redirectPath, error } = await searchParams;
  const initialError =
    error === "auth_callback_failed"
      ? "Email confirmation or authentication callback failed. Please try signing in again."
      : null;

  return (
    <AuthForm
      mode="login"
      redirectPath={redirectPath ?? "/dashboard"}
      initialError={initialError}
    />
  );
}
