import { z } from "zod";
import { REQUEST_STATUSES } from "@/lib/workflow/transitions";

export const uuidSchema = z.string().uuid("Invalid identifier format.");

const optionalNullableText = (maxLength: number) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .optional()
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((val) => val === null || val.length <= maxLength, {
      message: `Must be at most ${maxLength} characters.`,
    });

export const createRequestSchema = z.object({
  title: z
    .string({ message: "Title is required." })
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(160, "Title must be at most 160 characters."),
  description: z
    .string({ message: "Description is required." })
    .trim()
    .min(10, "Description must be at least 10 characters.")
    .max(4000, "Description must be at most 4000 characters."),
  category: optionalNullableText(80),
  quantity: z
    .union([
      z
        .number()
        .int("Quantity must be a whole number.")
        .positive("Quantity must be greater than 0."),
      z.null(),
      z.undefined(),
    ])
    .optional()
    .transform((val) => val ?? null),
  estimatedBudget: z
    .union([
      z
        .number()
        .nonnegative("Estimated budget cannot be negative.")
        .max(1_000_000_000_000, "Estimated budget is too large."),
      z.null(),
      z.undefined(),
    ])
    .optional()
    .transform((val) => val ?? null),
  currency: z
    .union([z.string(), z.null(), z.undefined()])
    .optional()
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim().toUpperCase();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((val) => val === null || (val.length >= 3 && val.length <= 10), {
      message:
        "Currency code must be between 3 and 10 characters (e.g. USD, INR).",
    }),
  reason: optionalNullableText(1000),
  aiExtracted: z.boolean().optional().default(false),
});

export const updateDraftRequestSchema = createRequestSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update the draft.",
  });

export const decisionCommentSchema = z.object({
  comment: optionalNullableText(2000),
});

export const reviewFeedbackSchema = z.object({
  comment: z
    .string({ message: "Review feedback comment is required." })
    .trim()
    .min(2, "Review feedback must be at least 2 characters.")
    .max(2000, "Review feedback must be at most 2000 characters."),
});

export const aiExtractInputSchema = z.object({
  text: z
    .string({ message: "Request text is required for extraction." })
    .trim()
    .min(10, "Please enter at least 10 characters describing your request.")
    .max(8000, "Input text must be at most 8000 characters."),
});

const aiNullableString = (maxLength: number, transformUpper = false) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .optional()
    .transform((v) => {
      if (v === null || v === undefined) return null;
      const trimmed = v.trim();
      if (trimmed.length === 0) return null;
      return transformUpper ? trimmed.toUpperCase() : trimmed;
    })
    .refine((v) => v === null || v.length <= maxLength, {
      message: `Must be at most ${maxLength} characters.`,
    });

export const aiExtractedOutputSchema = z.object({
  title: aiNullableString(160),
  description: aiNullableString(4000),
  category: aiNullableString(80),
  quantity: z
    .number()
    .int()
    .positive()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  estimatedBudget: z
    .number()
    .nonnegative()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  currency: aiNullableString(10, true).refine(
    (v) => v === null || v.length >= 3,
    { message: "Currency code must be at least 3 characters." }
  ),
  reason: aiNullableString(1000),
});

export const profileUpdateSchema = z.object({
  fullName: z
    .string({ message: "Full name is required." })
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be at most 120 characters."),
});

export const requestListQuerySchema = z.object({
  status: z
    .enum(REQUEST_STATUSES)
    .optional(),
  search: z
    .string()
    .trim()
    .max(120)
    .optional(),
  sortBy: z
    .enum(["createdAt", "updatedAt", "title", "status"])
    .optional()
    .default("updatedAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateDraftRequestInput = z.infer<typeof updateDraftRequestSchema>;
export type RequestListQuery = z.infer<typeof requestListQuerySchema>;
