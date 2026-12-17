import { describe, expect, it } from "vitest";
import { parseAndValidateExtractedJson } from "@/lib/ai/extract-request";
import { AppError } from "@/lib/api/response";
import {
  aiExtractInputSchema,
  createRequestSchema,
} from "@/lib/validation/schemas";

describe("Validation schemas and AI JSON parsing", () => {
  it("validates a complete request payload and normalizes optional fields", () => {
    const parsed = createRequestSchema.safeParse({
      title: "  Cloud Infrastructure Upgrade  ",
      description: "Provision 3 production database nodes with automated backups.",
      category: "",
      quantity: 3,
      estimatedBudget: 1200,
      currency: "usd",
      reason: "   ",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.title).toBe("Cloud Infrastructure Upgrade");
      expect(parsed.data.category).toBeNull();
      expect(parsed.data.currency).toBe("USD");
      expect(parsed.data.reason).toBeNull();
    }
  });

  it("accepts minimal required fields when optional fields are omitted", () => {
    const parsed = createRequestSchema.safeParse({
      title: "New Conference Room Display",
      description: "Purchase and mount a 65-inch display in Room 4B.",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.category).toBeNull();
      expect(parsed.data.quantity).toBeNull();
      expect(parsed.data.estimatedBudget).toBeNull();
      expect(parsed.data.currency).toBeNull();
      expect(parsed.data.reason).toBeNull();
      expect(parsed.data.aiExtracted).toBe(false);
    }
  });

  it("rejects missing or invalid required fields", () => {
    const missingTitle = createRequestSchema.safeParse({
      title: "",
      description: "Valid long enough description for testing.",
    });
    expect(missingTitle.success).toBe(false);

    const shortDesc = createRequestSchema.safeParse({
      title: "Valid Title",
      description: "Too short",
    });
    expect(shortDesc.success).toBe(false);

    const negativeBudget = createRequestSchema.safeParse({
      title: "Valid Title",
      description: "Valid long enough description for testing.",
      estimatedBudget: -50,
    });
    expect(negativeBudget.success).toBe(false);
  });

  it("validates AI extraction input length", () => {
    expect(aiExtractInputSchema.safeParse({ text: "short" }).success).toBe(
      false
    );
    expect(
      aiExtractInputSchema.safeParse({
        text: "We need 10 laptops for the engineering team before next sprint.",
      }).success
    ).toBe(true);
  });

  it("parses valid LLM JSON output including markdown code fences", () => {
    const raw = `\`\`\`json
    {
      "title": "Laptop Purchase Request",
      "description": "Purchase 10 laptops for the development team.",
      "category": "Equipment",
      "quantity": 10,
      "estimatedBudget": 500000,
      "currency": "inr",
      "reason": null
    }
    \`\`\``;

    const result = parseAndValidateExtractedJson(raw);
    expect(result).toEqual({
      title: "Laptop Purchase Request",
      description: "Purchase 10 laptops for the development team.",
      category: "Equipment",
      quantity: 10,
      estimatedBudget: 500000,
      currency: "INR",
      reason: null,
    });
  });

  it("leaves missing optional fields as null without fabricating values", () => {
    const result = parseAndValidateExtractedJson(
      JSON.stringify({
        title: "Monitor Replacement",
        description: "Replace broken monitor in conference room B.",
      })
    );
    expect(result.quantity).toBeNull();
    expect(result.estimatedBudget).toBeNull();
    expect(result.currency).toBeNull();
    expect(result.category).toBeNull();
    expect(result.reason).toBeNull();
  });

  it("normalizes empty strings in AI output to null", () => {
    const result = parseAndValidateExtractedJson(
      JSON.stringify({
        title: "Monitor Replacement",
        description: "Replace broken monitor in conference room B.",
        category: "",
        currency: "  ",
        reason: "",
      })
    );
    expect(result.category).toBeNull();
    expect(result.currency).toBeNull();
    expect(result.reason).toBeNull();
  });

  it("throws AppError on malformed JSON or invalid extracted schema", () => {
    expect(() => parseAndValidateExtractedJson("not valid json")).toThrowError(
      AppError
    );
    expect(() =>
      parseAndValidateExtractedJson(
        JSON.stringify({
          title: "Valid",
          quantity: -5,
        })
      )
    ).toThrowError(AppError);
  });
});
