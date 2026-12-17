import { AppError } from "@/lib/api/response";
import { aiExtractedOutputSchema } from "@/lib/validation/schemas";
import type { ExtractedRequestData } from "@/types/request";

const EXTRACTION_TIMEOUT_MS = 20_000;

const SYSTEM_PROMPT = `You are a structured request extraction assistant for an enterprise request management system.
Your task is to extract structured fields from unstructured business request text.

Return ONLY valid JSON matching this exact structure:
{
  "title": string | null,
  "description": string | null,
  "category": string | null,
  "quantity": number | null,
  "estimatedBudget": number | null,
  "currency": string | null,
  "reason": string | null
}

Strict rules:
1. Never invent, guess, or fabricate information absent from the user's text.
2. Return null for any optional field that is not stated or clearly implied in the text.
3. For quantity, return a positive integer or null.
4. For estimatedBudget, convert written magnitudes when explicitly stated (e.g., "5 lakh rupees" -> 500000, currency "INR"; "10k USD" -> 10000, currency "USD") as a plain number or null.
5. For currency, return a 3-letter ISO currency code (e.g., "INR", "USD", "EUR") when a currency is stated, otherwise null.
6. For title, provide a concise, professional summary title derived strictly from the text (or null if impossible).
7. For description, summarize the core request accurately without adding unstated claims.
8. Do not include markdown fences, comments, or extra keys outside the schema.`;

export type LlmProvider = "openai" | "gemini";

export function resolveLlmConfig(): {
  apiKey: string;
  provider: LlmProvider;
  model: string;
} {
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      "AI_NOT_CONFIGURED",
      "AI extraction is not configured on this server. Set LLM_API_KEY in environment variables.",
      503
    );
  }

  const explicitProvider = process.env.LLM_PROVIDER?.trim().toLowerCase();
  const provider: LlmProvider =
    explicitProvider === "gemini" || explicitProvider === "openai"
      ? explicitProvider
      : apiKey.startsWith("AIza")
        ? "gemini"
        : "openai";

  const model =
    process.env.LLM_MODEL?.trim() ||
    (provider === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini");

  return { apiKey, provider, model };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function parseAndValidateExtractedJson(rawText: string): ExtractedRequestData {
  const cleaned = stripJsonFences(rawText);
  let parsed: unknown;

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AppError(
      "AI_INVALID_JSON",
      "The AI model returned an invalid JSON response. Please try again or fill the form manually.",
      502
    );
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new AppError(
      "AI_EXTRACTION_INVALID_OUTPUT",
      "The AI model response did not match the expected object format.",
      502
    );
  }

  const validation = aiExtractedOutputSchema.safeParse(parsed);
  if (!validation.success) {
    throw new AppError(
      "AI_EXTRACTION_INVALID_OUTPUT",
      "Extracted AI fields failed schema validation.",
      502,
      validation.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      }))
    );
  }

  return validation.data;
}

async function callOpenAi(
  apiKey: string,
  model: string,
  text: string,
  signal: AbortSignal
): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal,
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "extracted_request",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              title: { type: ["string", "null"] },
              description: { type: ["string", "null"] },
              category: { type: ["string", "null"] },
              quantity: { type: ["integer", "null"] },
              estimatedBudget: { type: ["number", "null"] },
              currency: { type: ["string", "null"] },
              reason: { type: ["string", "null"] },
            },
            required: [
              "title",
              "description",
              "category",
              "quantity",
              "estimatedBudget",
              "currency",
              "reason",
            ],
          },
        },
      },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: text },
      ],
    }),
  });

  if (!response.ok) {
    throw new AppError(
      "AI_PROVIDER_ERROR",
      `LLM provider returned status ${response.status}. Please try again shortly.`,
      502
    );
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };

  const content = payload.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new AppError(
      "AI_EMPTY_RESPONSE",
      "The AI provider returned an empty response.",
      502
    );
  }

  return content;
}

async function callGemini(
  apiKey: string,
  model: string,
  text: string,
  signal: AbortSignal
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text }],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING", nullable: true },
            description: { type: "STRING", nullable: true },
            category: { type: "STRING", nullable: true },
            quantity: { type: "INTEGER", nullable: true },
            estimatedBudget: { type: "NUMBER", nullable: true },
            currency: { type: "STRING", nullable: true },
            reason: { type: "STRING", nullable: true },
          },
          required: [
            "title",
            "description",
            "category",
            "quantity",
            "estimatedBudget",
            "currency",
            "reason",
          ],
        },
      },
    }),
  });

  if (!response.ok) {
    throw new AppError(
      "AI_PROVIDER_ERROR",
      `LLM provider returned status ${response.status}. Please try again shortly.`,
      502
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const content = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content || typeof content !== "string") {
    throw new AppError(
      "AI_EMPTY_RESPONSE",
      "The AI provider returned an empty response.",
      502
    );
  }

  return content;
}

export async function extractStructuredRequest(
  text: string
): Promise<ExtractedRequestData> {
  const { apiKey, provider, model } = resolveLlmConfig();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTRACTION_TIMEOUT_MS);

  try {
    const rawContent =
      provider === "gemini"
        ? await callGemini(apiKey, model, text, controller.signal)
        : await callOpenAi(apiKey, model, text, controller.signal);

    return parseAndValidateExtractedJson(rawContent);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new AppError(
        "AI_TIMEOUT",
        "AI extraction timed out. Please try again or enter the request details manually.",
        504
      );
    }
    throw new AppError(
      "AI_PROVIDER_ERROR",
      "Unable to reach the AI extraction service. Please enter details manually.",
      502
    );
  } finally {
    clearTimeout(timer);
  }
}
