import type { NextRequest } from "next/server";
import {
  parseRequiredJsonBody,
  validateUuidParam,
} from "@/lib/api/request-helpers";
import { apiSuccess, handleApiError } from "@/lib/api/response";
import { requireAuthenticatedContext } from "@/lib/services/auth-service";
import {
  getRequestDetailById,
  updateDraftRequest,
} from "@/lib/services/request-service";
import { updateDraftRequestSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { id } = await context.params;
    const requestId = validateUuidParam(id);

    const detail = await getRequestDetailById(supabase, user, requestId);
    return apiSuccess(detail, "Request retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { id } = await context.params;
    const requestId = validateUuidParam(id);
    const body = await parseRequiredJsonBody(request);
    const input = updateDraftRequestSchema.parse(body);

    const updated = await updateDraftRequest(supabase, user, requestId, input);
    return apiSuccess(updated, "Draft request updated successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}
