import type { NextRequest } from "next/server";
import { parseRequiredJsonBody } from "@/lib/api/request-helpers";
import { apiSuccess, handleApiError } from "@/lib/api/response";
import {
  requireAuthenticatedContext,
  updateUserFullName,
} from "@/lib/services/auth-service";
import { profileUpdateSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { user } = await requireAuthenticatedContext();
    return apiSuccess(user, "Profile retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const body = await parseRequiredJsonBody(request);
    const { fullName } = profileUpdateSchema.parse(body);

    const updated = await updateUserFullName(supabase, user.id, fullName);
    return apiSuccess(
      { ...updated, email: user.email },
      "Profile updated successfully."
    );
  } catch (error) {
    return handleApiError(error);
  }
}
