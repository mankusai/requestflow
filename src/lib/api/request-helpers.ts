import type { NextRequest } from "next/server";
import { AppError } from "@/lib/api/response";
import { uuidSchema } from "@/lib/validation/schemas";

export function validateUuidParam(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throw new AppError("INVALID_ID", "The provided request ID is not a valid UUID.", 400);
  }
  return parsed.data;
}

export async function parseRequiredJsonBody(request: NextRequest): Promise<unknown> {
  const raw = await request.text();
  if (!raw || raw.trim().length === 0) {
    throw new AppError("INVALID_JSON", "Request body is required.", 400);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("INVALID_JSON", "Malformed JSON request body.", 400);
  }
}

export async function parseOptionalJsonBody(
  request: NextRequest
): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (!raw || raw.trim().length === 0) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AppError("INVALID_JSON", "Malformed JSON request body.", 400);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new AppError("INVALID_PAYLOAD", "Request body must be a JSON object.", 400);
  }
  return parsed as Record<string, unknown>;
}
