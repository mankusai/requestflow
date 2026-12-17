import type { NextRequest } from "next/server";
import {
  parseRequiredJsonBody,
  validateUuidParam,
} from "@/lib/api/request-helpers";
import { apiSuccess, handleApiError } from "@/lib/api/response";
import { requireAuthenticatedContext } from "@/lib/services/auth-service";
import { addReviewerFeedback } from "@/lib/services/request-service";
import { reviewFeedbackSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { id } = await context.params;
    const requestId = validateUuidParam(id);
    const body = await parseRequiredJsonBody(request);
    const { comment } = reviewFeedbackSchema.parse(body);

    const review = await addReviewerFeedback(supabase, user, requestId, comment);
    return apiSuccess(review, "Review feedback saved successfully.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
