"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiExtractPanel } from "@/components/forms/ai-extract-panel";
import {
  buildInitialFormValues,
  mergeExtractedIntoForm,
  RequestForm,
  type RequestFormValues,
} from "@/components/forms/request-form";
import type { ExtractedRequestData, RequestRecord } from "@/types/request";

export function NewRequestClient() {
  const router = useRouter();
  const [formKey, setFormKey] = useState(0);
  const [formValues, setFormValues] = useState<RequestFormValues>(() =>
    buildInitialFormValues()
  );
  const [aiSuggestedFields, setAiSuggestedFields] = useState<Set<string>>(
    () => new Set()
  );

  function handleExtracted(extracted: ExtractedRequestData) {
    const merged = mergeExtractedIntoForm(formValues, extracted);
    setFormValues(merged.values);
    setAiSuggestedFields(merged.suggestedKeys);
    setFormKey((prev) => prev + 1);
  }

  async function createDraft(payload: {
    title: string;
    description: string;
    category: string | null;
    quantity: number | null;
    estimatedBudget: number | null;
    currency: string | null;
    reason: string | null;
    aiExtracted: boolean;
  }): Promise<RequestRecord> {
    const response = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const json = (await response.json()) as {
      success: boolean;
      data?: RequestRecord;
      error?: { message?: string };
    };

    if (!response.ok || !json.success || !json.data) {
      throw new Error(json.error?.message ?? "Failed to create draft request.");
    }

    return json.data;
  }

  async function handleSaveDraft(payload: Parameters<typeof createDraft>[0]) {
    const created = await createDraft(payload);
    router.push(`/requests/${created.id}`);
    router.refresh();
    return created;
  }

  async function handleSaveAndSubmit(
    payload: Parameters<typeof createDraft>[0]
  ) {
    const created = await createDraft(payload);

    const submitResponse = await fetch(`/api/requests/${created.id}/submit`, {
      method: "PATCH",
    });

    const submitJson = (await submitResponse.json()) as {
      success: boolean;
      error?: { message?: string };
    };

    if (!submitResponse.ok || !submitJson.success) {
      // Draft was created; send user to the draft page with clear error or let them submit there
      router.push(`/requests/${created.id}`);
      router.refresh();
      throw new Error(
        submitJson.error?.message ??
          "Draft saved, but submission failed. You can submit from the request page."
      );
    }

    router.push(`/requests/${created.id}`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
          Create Request
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Extract structured fields from plain text or fill in the request form
          directly.
        </p>
      </div>

      <AiExtractPanel onExtracted={handleExtracted} />

      <RequestForm
        key={formKey}
        mode="create"
        initialValues={formValues}
        aiSuggestedFields={aiSuggestedFields}
        onSaveDraft={handleSaveDraft}
        onSaveAndSubmit={handleSaveAndSubmit}
        onCancel={() => router.push("/requests")}
      />
    </div>
  );
}
