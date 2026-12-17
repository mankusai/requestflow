import type { NextRequest } from "next/server";
import { validateUuidParam } from "@/lib/api/request-helpers";
import { apiSuccess, handleApiError } from "@/lib/api/response";
import { requireAuthenticatedContext } from "@/lib/services/auth-service";
import { transitionRequestStatus } from "@/lib/services/request-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { id } = await context.params;
    const requestId = validateUuidParam(id);

    const updated = await transitionRequestStatus(
      supabase,
      user,
      requestId,
      "Submitted"
    );
    return apiSuccess(updated, "Request submitted successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}
