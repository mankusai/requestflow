import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/services/auth-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    const { user } = await getAuthenticatedContext();
    if (user) {
      redirect("/dashboard");
    }
  } catch {
    // If Supabase env is not yet configured, direct to /login
  }
  redirect("/login");
}
