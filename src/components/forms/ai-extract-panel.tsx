"use client";

import { AlertCircle, CheckCircle2, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ExtractedRequestData } from "@/types/request";

interface AiExtractPanelProps {
  onExtracted: (data: ExtractedRequestData) => void;
}

const SAMPLE_PLACEHOLDER =
  'Paste unstructured request notes, e.g. "We need approval for purchasing 10 new laptops for the development team. The estimated budget is 5 lakh rupees. This is required before the next project begins."';

export function AiExtractPanel({ onExtracted }: AiExtractPanelProps) {
  const [rawText, setRawText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractedSummary, setExtractedSummary] =
    useState<ExtractedRequestData | null>(null);

  async function handleExtract() {
    setError(null);
    const trimmed = rawText.trim();
    if (trimmed.length < 10) {
      setError("Please enter at least 10 characters to extract request details.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/ai/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });

      const payload = (await response.json()) as {
        success: boolean;
        data?: ExtractedRequestData;
        error?: { message?: string };
      };

      if (!response.ok || !payload.success || !payload.data) {
        setError(
          payload.error?.message ??
            "Failed to extract structured details. You can fill the form manually below."
        );
        return;
      }

      setExtractedSummary(payload.data);
      onExtracted(payload.data);
    } catch {
      setError(
        "Network error while contacting AI extraction service. Please fill the form manually."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-zinc-700" />
            <h2 className="text-sm font-semibold text-zinc-900">
              AI-Assisted Field Extraction
            </h2>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Paste plain-text notes to pre-fill the draft fields below. AI
            suggestions are never submitted automatically and remain editable.
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-3">
        <textarea
          rows={3}
          maxLength={8000}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={SAMPLE_PLACEHOLDER}
          disabled={loading}
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 disabled:bg-zinc-50"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-zinc-500">
            Missing details stay empty (`null`) and will not be invented.
          </span>
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={handleExtract}
            disabled={rawText.trim().length < 10}
          >
            {loading ? "Extracting..." : "Extract Draft Fields"}
          </Button>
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

        {extractedSummary ? (
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-medium">
                AI-suggested values applied to the form below
              </p>
              <p className="mt-0.5 text-amber-800">
                Review and edit every field before saving as a draft or
                submitting. Unspecified fields were left blank.
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
