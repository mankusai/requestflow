import type { NextRequest } from "next/server";
import { extractStructuredRequest } from "@/lib/ai/extract-request";
import { parseRequiredJsonBody } from "@/lib/api/request-helpers";
import { apiSuccess, handleApiError } from "@/lib/api/response";
import { requireAuthenticatedContext } from "@/lib/services/auth-service";
import { aiExtractInputSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  try {
    await requireAuthenticatedContext();
    const body = await parseRequiredJsonBody(request);
    const { text } = aiExtractInputSchema.parse(body);

    const extracted = await extractStructuredRequest(text);
    return apiSuccess(
      extracted,
      "Structured request fields extracted. Review and confirm before saving."
    );
  } catch (error) {
    return handleApiError(error);
  }
}
