"use client";

import { AlertCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { ExtractedRequestData, RequestRecord } from "@/types/request";

export interface RequestFormValues {
  title: string;
  description: string;
  category: string;
  quantity: string;
  estimatedBudget: string;
  currency: string;
  reason: string;
  aiExtracted: boolean;
}

interface RequestFormProps {
  mode: "create" | "edit";
  initialValues?: Partial<RequestFormValues>;
  aiSuggestedFields?: Set<string>;
  onSaveDraft: (payload: {
    title: string;
    description: string;
    category: string | null;
    quantity: number | null;
    estimatedBudget: number | null;
    currency: string | null;
    reason: string | null;
    aiExtracted: boolean;
  }) => Promise<RequestRecord | void>;
  onSaveAndSubmit?: (payload: {
    title: string;
    description: string;
    category: string | null;
    quantity: number | null;
    estimatedBudget: number | null;
    currency: string | null;
    reason: string | null;
    aiExtracted: boolean;
  }) => Promise<void>;
  onCancel?: () => void;
}

export function buildInitialFormValues(
  record?: Partial<RequestRecord>
): RequestFormValues {
  return {
    title: record?.title ?? "",
    description: record?.description ?? "",
    category: record?.category ?? "",
    quantity: record?.quantity !== null && record?.quantity !== undefined ? String(record.quantity) : "",
    estimatedBudget:
      record?.estimatedBudget !== null && record?.estimatedBudget !== undefined
        ? String(record.estimatedBudget)
        : "",
    currency: record?.currency ?? "",
    reason: record?.reason ?? "",
    aiExtracted: record?.aiExtracted ?? false,
  };
}

export function mergeExtractedIntoForm(
  prev: RequestFormValues,
  extracted: ExtractedRequestData
): { values: RequestFormValues; suggestedKeys: Set<string> } {
  const suggestedKeys = new Set<string>();

  if (extracted.title) suggestedKeys.add("title");
  if (extracted.description) suggestedKeys.add("description");
  if (extracted.category) suggestedKeys.add("category");
  if (extracted.quantity !== null) suggestedKeys.add("quantity");
  if (extracted.estimatedBudget !== null) suggestedKeys.add("estimatedBudget");
  if (extracted.currency) suggestedKeys.add("currency");
  if (extracted.reason) suggestedKeys.add("reason");

  return {
    suggestedKeys,
    values: {
      title: extracted.title ?? prev.title,
      description: extracted.description ?? prev.description,
      category: extracted.category ?? "",
      quantity: extracted.quantity !== null ? String(extracted.quantity) : "",
      estimatedBudget:
        extracted.estimatedBudget !== null ? String(extracted.estimatedBudget) : "",
      currency: extracted.currency ?? "",
      reason: extracted.reason ?? "",
      aiExtracted: true,
    },
  };
}

function AiBadge({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <span className="ml-2 inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
      AI-suggested
    </span>
  );
}

export function RequestForm({
  mode,
  initialValues,
  aiSuggestedFields,
  onSaveDraft,
  onSaveAndSubmit,
  onCancel,
}: RequestFormProps) {
  const [title, setTitle] = useState(initialValues?.title ?? "");
  const [description, setDescription] = useState(initialValues?.description ?? "");
  const [category, setCategory] = useState(initialValues?.category ?? "");
  const [quantity, setQuantity] = useState(initialValues?.quantity ?? "");
  const [estimatedBudget, setEstimatedBudget] = useState(
    initialValues?.estimatedBudget ?? ""
  );
  const [currency, setCurrency] = useState(initialValues?.currency ?? "");
  const [reason, setReason] = useState(initialValues?.reason ?? "");
  const [aiExtracted] = useState(initialValues?.aiExtracted ?? false);

  const [confirmedFields, setConfirmedFields] = useState<Set<string>>(
    () => new Set()
  );
  const [savingAction, setSavingAction] = useState<"draft" | "submit" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const isFieldSuggested = (field: string) =>
    Boolean(aiSuggestedFields?.has(field)) && !confirmedFields.has(field);

  function markEdited(field: string) {
    if (aiSuggestedFields?.has(field) && !confirmedFields.has(field)) {
      setConfirmedFields((prev) => new Set(prev).add(field));
    }
  }

  function validateAndBuildPayload() {
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();

    if (trimmedTitle.length < 3 || trimmedTitle.length > 160) {
      throw new Error("Title must be between 3 and 160 characters.");
    }
    if (trimmedDesc.length < 10 || trimmedDesc.length > 4000) {
      throw new Error("Description must be between 10 and 4000 characters.");
    }

    let parsedQty: number | null = null;
    if (quantity.trim().length > 0) {
      const n = Number(quantity.trim());
      if (!Number.isInteger(n) || n <= 0) {
        throw new Error("Quantity must be a positive whole number.");
      }
      parsedQty = n;
    }

    let parsedBudget: number | null = null;
    if (estimatedBudget.trim().length > 0) {
      const n = Number(estimatedBudget.trim());
      if (!Number.isFinite(n) || n < 0) {
        throw new Error("Estimated budget must be a valid non-negative number.");
      }
      parsedBudget = n;
    }

    const trimmedCurrency = currency.trim().toUpperCase();
    if (
      trimmedCurrency.length > 0 &&
      (trimmedCurrency.length < 3 || trimmedCurrency.length > 10)
    ) {
      throw new Error("Currency must be a 3–10 character code (e.g. USD, INR).");
    }

    return {
      title: trimmedTitle,
      description: trimmedDesc,
      category: category.trim() || null,
      quantity: parsedQty,
      estimatedBudget: parsedBudget,
      currency: trimmedCurrency || null,
      reason: reason.trim() || null,
      aiExtracted,
    };
  }

  async function handleAction(action: "draft" | "submit") {
    setError(null);
    let payload: ReturnType<typeof validateAndBuildPayload>;
    try {
      payload = validateAndBuildPayload();
    } catch (validationErr) {
      setError(
        validationErr instanceof Error
          ? validationErr.message
          : "Please check the form fields."
      );
      return;
    }

    setSavingAction(action);
    try {
      if (action === "submit" && onSaveAndSubmit) {
        await onSaveAndSubmit(payload);
      } else {
        await onSaveDraft(payload);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save request."
      );
    } finally {
      setSavingAction(null);
    }
  }

  function handleSubmitEvent(e: FormEvent) {
    e.preventDefault();
    void handleAction("draft");
  }

  return (
    <form
      onSubmit={handleSubmitEvent}
      className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-5"
    >
      <div className="border-b border-zinc-200 pb-4">
        <h2 className="text-base font-semibold text-zinc-900">
          {mode === "create" ? "Request Details" : "Edit Draft Request"}
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          Required fields are marked with *. Saving stores a Draft that you can
          review before submitting.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="space-y-4">
        <div>
          <label
            htmlFor="req-title"
            className="block text-xs font-medium text-zinc-700"
          >
            Title *
            <AiBadge visible={isFieldSuggested("title")} />
          </label>
          <input
            id="req-title"
            type="text"
            required
            minLength={3}
            maxLength={160}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              markEdited("title");
            }}
            placeholder="e.g. Engineering Team Laptop Procurement"
            className="mt-1.5 h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
        </div>

        <div>
          <label
            htmlFor="req-description"
            className="block text-xs font-medium text-zinc-700"
          >
            Description *
            <AiBadge visible={isFieldSuggested("description")} />
          </label>
          <textarea
            id="req-description"
            required
            minLength={10}
            maxLength={4000}
            rows={4}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              markEdited("description");
            }}
            placeholder="Describe the request scope, deliverables, and timeline..."
            className="mt-1.5 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="req-category"
              className="block text-xs font-medium text-zinc-700"
            >
              Category
              <AiBadge visible={isFieldSuggested("category")} />
            </label>
            <input
              id="req-category"
              type="text"
              maxLength={80}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                markEdited("category");
              }}
              placeholder="e.g. Equipment"
              className="mt-1.5 h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>

          <div>
            <label
              htmlFor="req-quantity"
              className="block text-xs font-medium text-zinc-700"
            >
              Quantity
              <AiBadge visible={isFieldSuggested("quantity")} />
            </label>
            <input
              id="req-quantity"
              type="number"
              min={1}
              step={1}
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value);
                markEdited("quantity");
              }}
              placeholder="e.g. 10"
              className="mt-1.5 h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>

          <div>
            <label
              htmlFor="req-budget"
              className="block text-xs font-medium text-zinc-700"
            >
              Estimated Budget
              <AiBadge visible={isFieldSuggested("estimatedBudget")} />
            </label>
            <input
              id="req-budget"
              type="number"
              min={0}
              step="0.01"
              value={estimatedBudget}
              onChange={(e) => {
                setEstimatedBudget(e.target.value);
                markEdited("estimatedBudget");
              }}
              placeholder="e.g. 500000"
              className="mt-1.5 h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>

          <div>
            <label
              htmlFor="req-currency"
              className="block text-xs font-medium text-zinc-700"
            >
              Currency
              <AiBadge visible={isFieldSuggested("currency")} />
            </label>
            <input
              id="req-currency"
              type="text"
              maxLength={10}
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value.toUpperCase());
                markEdited("currency");
              }}
              placeholder="e.g. INR, USD"
              className="mt-1.5 h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="req-reason"
            className="block text-xs font-medium text-zinc-700"
          >
            Business Justification / Reason
            <AiBadge visible={isFieldSuggested("reason")} />
          </label>
          <textarea
            id="req-reason"
            rows={2}
            maxLength={1000}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              markEdited("reason");
            }}
            placeholder="Optional business context or urgency..."
            className="mt-1.5 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-zinc-200 pt-4">
        {onCancel ? (
          <Button
            variant="outline"
            size="md"
            onClick={onCancel}
            disabled={savingAction !== null}
          >
            Cancel
          </Button>
        ) : null}

        <Button
          type="submit"
          variant={onSaveAndSubmit ? "outline" : "primary"}
          size="md"
          loading={savingAction === "draft"}
          disabled={savingAction !== null}
        >
          {mode === "create" ? "Save as Draft" : "Save Changes"}
        </Button>

        {onSaveAndSubmit ? (
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={savingAction === "submit"}
            disabled={savingAction !== null}
            onClick={() => void handleAction("submit")}
          >
            Save &amp; Submit
          </Button>
        ) : null}
      </div>
    </form>
  );
}
