import type { NextRequest } from "next/server";
import { parseRequiredJsonBody } from "@/lib/api/request-helpers";
import { apiSuccess, handleApiError } from "@/lib/api/response";
import { requireAuthenticatedContext } from "@/lib/services/auth-service";
import {
  createDraftRequest,
  listRequestsForUser,
} from "@/lib/services/request-service";
import {
  createRequestSchema,
  requestListQuerySchema,
} from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const sp = request.nextUrl.searchParams;

    const query = requestListQuerySchema.parse({
      status: sp.get("status") || undefined,
      search: sp.get("search") || undefined,
      sortBy: sp.get("sortBy") || undefined,
      sortOrder: sp.get("sortOrder") || undefined,
    });

    const result = await listRequestsForUser(supabase, user, query);
    return apiSuccess(result, "Requests retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const body = await parseRequiredJsonBody(request);
    const input = createRequestSchema.parse(body);

    const created = await createDraftRequest(supabase, user, input);
    return apiSuccess(created, "Draft request created successfully.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
