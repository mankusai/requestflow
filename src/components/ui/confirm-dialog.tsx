"use client";

import { AlertTriangle, X } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "primary" | "danger";
  loading?: boolean;
  commentLabel?: string;
  commentValue?: string;
  onCommentChange?: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  loading = false,
  commentLabel,
  commentValue,
  onCommentChange,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-lg">
        <div className="flex items-start justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {confirmVariant === "danger" ? (
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-rose-50 text-rose-600 border border-rose-200">
                <AlertTriangle className="h-4 w-4" />
              </div>
            ) : null}
            <h2
              id="confirm-dialog-title"
              className="text-base font-semibold text-zinc-900"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 disabled:opacity-50"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <p className="text-sm text-zinc-600 leading-relaxed">{description}</p>

          {commentLabel && onCommentChange ? (
            <div className="space-y-1.5">
              <label
                htmlFor="confirm-dialog-comment"
                className="block text-xs font-medium text-zinc-700"
              >
                {commentLabel}
              </label>
              <textarea
                id="confirm-dialog-comment"
                rows={3}
                maxLength={2000}
                value={commentValue ?? ""}
                onChange={(e) => onCommentChange(e.target.value)}
                placeholder="Optional note for the request record..."
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 bg-zinc-50 px-5 py-3 rounded-b-lg">
          <Button
            variant="outline"
            size="md"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            variant={confirmVariant}
            size="md"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
