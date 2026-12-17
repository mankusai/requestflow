import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/services/auth-service";

export async function requirePageAuth(currentPath: string) {
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) {
    redirect(`/login?redirect=${encodeURIComponent(currentPath)}`);
  }
  return { supabase, user };
}
