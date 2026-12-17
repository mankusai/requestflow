import type { NextRequest } from "next/server";
import {
  parseOptionalJsonBody,
  validateUuidParam,
} from "@/lib/api/request-helpers";
import { apiSuccess, handleApiError } from "@/lib/api/response";
import { requireAuthenticatedContext } from "@/lib/services/auth-service";
import { transitionRequestStatus } from "@/lib/services/request-service";
import { decisionCommentSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { id } = await context.params;
    const requestId = validateUuidParam(id);
    const body = await parseOptionalJsonBody(request);
    const { comment } = decisionCommentSchema.parse(body);

    const updated = await transitionRequestStatus(
      supabase,
      user,
      requestId,
      "Approved",
      comment
    );
    return apiSuccess(updated, "Request approved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}
