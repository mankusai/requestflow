
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/api/response";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ProfileRecord, UserRole } from "@/types/request";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

interface ProfileRow {
  id: string;
  full_name: string;
  role: string;
  created_at: string;
}

function normalizeRole(role: string): UserRole {
  if (role === "reviewer") return "reviewer";
  return "creator";
}

export function mapProfileRow(row: ProfileRow): ProfileRecord {
  return {
    id: row.id,
    fullName: row.full_name,
    role: normalizeRole(row.role),
    createdAt: row.created_at,
  };
}

export async function getAuthenticatedContext(): Promise<{
  supabase: SupabaseClient;
  user: AuthenticatedUser | null;
}> {
  const supabase = await createServerSupabaseClient();

  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    console.error("AUTHENTICATION ERROR:", authError?.message);
    return { supabase, user: null };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, role, created_at")
    .eq("id", authUser.id)
    .maybeSingle<ProfileRow>();

  if (profileError) {
    console.error(
      "PROFILE DATABASE ERROR:",
      JSON.stringify(
        profileError,
        Object.getOwnPropertyNames(profileError),
        2
      )
    );

    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load authenticated user profile.",
      500
    );
  }

  if (!profile) {
    console.error("PROFILE NOT FOUND FOR USER:", authUser.id);

    throw new AppError(
      "PROFILE_NOT_FOUND",
      "User profile has not been initialized. Please contact an administrator.",
      403
    );
  }

  return {
    supabase,
    user: {
      id: profile.id,
      email: authUser.email ?? "",
      fullName: profile.full_name,
      role: normalizeRole(profile.role),
      createdAt: profile.created_at,
    },
  };
}

export async function requireAuthenticatedContext(): Promise<{
  supabase: SupabaseClient;
  user: AuthenticatedUser;
}> {
  const { supabase, user } = await getAuthenticatedContext();

  if (!user) {
    throw new AppError(
      "UNAUTHORIZED",
      "Authentication is required to access this resource.",
      401
    );
  }

  return { supabase, user };
}

export async function updateUserFullName(
  supabase: SupabaseClient,
  userId: string,
  fullName: string
): Promise<ProfileRecord> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName.trim() })
    .eq("id", userId)
    .select("id, full_name, role, created_at")
    .single<ProfileRow>();

  if (error || !data) {
    console.error("PROFILE UPDATE ERROR:", error?.message);

    throw new AppError(
      "DATABASE_ERROR",
      "Unable to update profile information.",
      500
    );
  }

  return mapProfileRow(data);
}
