"use client";

import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Edit3,
  MessageSquare,
  Send,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  buildInitialFormValues,
  RequestForm,
} from "@/components/forms/request-form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DecisionBadge, StatusBadge } from "@/components/ui/status-badge";
import {
  formatActivityAction,
  formatBudget,
  formatDateTime,
} from "@/lib/utils/format";
import type { RequestDetail, RequestRecord, UserRole } from "@/types/request";

interface RequestDetailViewProps {
  initialDetail: RequestDetail;
  currentUserId: string;
  currentUserRole: UserRole;
}

export function RequestDetailView({
  initialDetail,
  currentUserId,
  currentUserRole,
}: RequestDetailViewProps) {
  const router = useRouter();
  const [detail, setDetail] = useState<RequestDetail>(initialDetail);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [savingFeedback, setSavingFeedback] = useState(false);

  const [confirmAction, setConfirmAction] = useState<
    "submit" | "cancel" | "approve" | "reject" | null
  >(null);
  const [decisionComment, setDecisionComment] = useState("");
  const [transitioning, setTransitioning] = useState(false);

  const isOwner = detail.createdBy === currentUserId;
  const canEdit =
    currentUserRole === "creator" && isOwner && detail.status === "Draft";
  const canSubmit =
    currentUserRole === "creator" && isOwner && detail.status === "Draft";
  const canCancel =
    currentUserRole === "creator" &&
    isOwner &&
    (detail.status === "Draft" || detail.status === "Submitted");
  const canReviewDecision =
    currentUserRole === "reviewer" && detail.status === "Submitted";
  const canAddFeedback =
    currentUserRole === "reviewer" &&
    (detail.status === "Submitted" ||
      detail.status === "Approved" ||
      detail.status === "Rejected");

  async function refreshDetail() {
    const res = await fetch(`/api/requests/${detail.id}`);
    const payload = (await res.json()) as {
      success: boolean;
      data?: RequestDetail;
      error?: { message?: string };
    };
    if (res.ok && payload.success && payload.data) {
      setDetail(payload.data);
    }
    router.refresh();
  }

  async function handleSaveDraftEdits(payload: {
    title: string;
    description: string;
    category: string | null;
    quantity: number | null;
    estimatedBudget: number | null;
    currency: string | null;
    reason: string | null;
    aiExtracted: boolean;
  }): Promise<RequestRecord> {
    const res = await fetch(`/api/requests/${detail.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const json = (await res.json()) as {
      success: boolean;
      data?: RequestRecord;
      error?: { message?: string };
    };

    if (!res.ok || !json.success || !json.data) {
      throw new Error(json.error?.message ?? "Failed to update draft.");
    }

    setIsEditing(false);
    await refreshDetail();
    return json.data;
  }

  async function executeTransition() {
    if (!confirmAction) return;
    setTransitioning(true);
    setError(null);

    const endpoint = `/api/requests/${detail.id}/${confirmAction}`;
    const needsBody =
      confirmAction === "approve" || confirmAction === "reject";

    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        ...(needsBody
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                comment: decisionComment.trim() || null,
              }),
            }
          : {}),
      });

      const json = (await res.json()) as {
        success: boolean;
        error?: { message?: string };
      };

      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Action could not be completed.");
        return;
      }

      setConfirmAction(null);
      setDecisionComment("");
      setIsEditing(false);
      await refreshDetail();
    } catch {
      setError("Network error while updating request status.");
    } finally {
      setTransitioning(false);
    }
  }

  async function handleFeedbackSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = feedbackComment.trim();
    if (trimmed.length < 2) {
      setError("Please enter at least 2 characters of feedback.");
      return;
    }

    setSavingFeedback(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${detail.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: trimmed }),
      });

      const json = (await res.json()) as {
        success: boolean;
        error?: { message?: string };
      };

      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Failed to save feedback.");
        return;
      }

      setFeedbackComment("");
      await refreshDetail();
    } catch {
      setError("Network error while saving feedback.");
    } finally {
      setSavingFeedback(false);
    }
  }

  const dialogConfig = {
    submit: {
      title: "Submit Request for Review",
      description:
        "Once submitted, this request enters the reviewer queue and its details cannot be edited.",
      confirmLabel: "Submit Request",
      variant: "primary" as const,
      hasComment: false,
    },
    cancel: {
      title: "Cancel Request",
      description:
        "Are you sure you want to cancel this request? Cancelled requests cannot be reopened or submitted.",
      confirmLabel: "Cancel Request",
      variant: "danger" as const,
      hasComment: false,
    },
    approve: {
      title: "Approve Request",
      description:
        "Approving this request marks it as finalized. It cannot be cancelled after approval.",
      confirmLabel: "Approve Request",
      variant: "primary" as const,
      hasComment: true,
    },
    reject: {
      title: "Reject Request",
      description:
        "Rejecting this request marks it as finalized. Provide an optional explanation for the creator.",
      confirmLabel: "Reject Request",
      variant: "danger" as const,
      hasComment: true,
    },
  };

  const activeDialog = confirmAction ? dialogConfig[confirmAction] : null;

  return (
    <div className="space-y-6">
      {/* Header & Action Controls */}
      <div className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detail.status} />
              {detail.aiExtracted ? (
                <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-600">
                  AI-assisted draft
                </span>
              ) : null}
              <span className="text-xs text-zinc-500 font-mono">
                ID: {detail.id.slice(0, 8)}
              </span>
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 break-words">
              {detail.title}
            </h1>
            <p className="text-xs text-zinc-500">
              Created by{" "}
              <span className="font-medium text-zinc-700">
                {detail.creatorName ?? "Creator"}
              </span>{" "}
              on {formatDateTime(detail.createdAt)} · Last updated{" "}
              {formatDateTime(detail.updatedAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canEdit ? (
              <Button
                variant="outline"
                size="md"
                onClick={() => setIsEditing((prev) => !prev)}
              >
                <Edit3 className="h-4 w-4" />
                {isEditing ? "Close Editor" : "Edit Draft"}
              </Button>
            ) : null}

            {canSubmit ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => setConfirmAction("submit")}
              >
                <Send className="h-4 w-4" />
                Submit for Review
              </Button>
            ) : null}

            {canCancel ? (
              <Button
                variant="outline"
                size="md"
                onClick={() => setConfirmAction("cancel")}
              >
                <Ban className="h-4 w-4" />
                Cancel Request
              </Button>
            ) : null}

            {canReviewDecision ? (
              <>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setDecisionComment("");
                    setConfirmAction("approve");
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  onClick={() => {
                    setDecisionComment("");
                    setConfirmAction("reject");
                  }}
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}
      </div>

      {/* Inline Draft Editor */}
      {isEditing && canEdit ? (
        <RequestForm
          mode="edit"
          initialValues={buildInitialFormValues(detail)}
          onSaveDraft={handleSaveDraftEdits}
          onCancel={() => setIsEditing(false)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Main Request Details */}
          <div className="lg:col-span-2 space-y-6">
            <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Description
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-800">
                  {detail.description}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-zinc-200 pt-4 sm:grid-cols-3">
                <div>
                  <span className="block text-xs font-medium text-zinc-500">
                    Category
                  </span>
                  <span className="mt-1 block text-sm font-medium text-zinc-900">
                    {detail.category ?? "Not specified"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs font-medium text-zinc-500">
                    Quantity
                  </span>
                  <span className="mt-1 block text-sm font-medium text-zinc-900">
                    {detail.quantity !== null ? detail.quantity : "Not specified"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs font-medium text-zinc-500">
                    Estimated Budget
                  </span>
                  <span className="mt-1 block text-sm font-medium text-zinc-900">
                    {formatBudget(detail.estimatedBudget, detail.currency)}
                  </span>
                </div>
              </div>

              {detail.reason ? (
                <div className="border-t border-zinc-200 pt-4">
                  <span className="block text-xs font-medium text-zinc-500">
                    Business Justification
                  </span>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-800">
                    {detail.reason}
                  </p>
                </div>
              ) : null}
            </section>

            {/* Review History & Feedback */}
            <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-zinc-500" />
                <h2 className="text-sm font-semibold text-zinc-900">
                  Review Decisions &amp; Feedback
                </h2>
              </div>

              {canAddFeedback ? (
                <form onSubmit={handleFeedbackSubmit} className="space-y-2.5">
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                    placeholder="Add reviewer notes or feedback for the creator..."
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      loading={savingFeedback}
                      disabled={feedbackComment.trim().length < 2}
                    >
                      Save Feedback
                    </Button>
                  </div>
                </form>
              ) : null}

              {detail.reviews.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No reviewer decisions or comments recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 border-t border-zinc-200">
                  {detail.reviews.map((review) => (
                    <div key={review.id} className="py-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <DecisionBadge decision={review.decision} />
                          <span className="text-xs font-medium text-zinc-900">
                            {review.reviewerName ?? "Reviewer"}
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          {formatDateTime(review.createdAt)}
                        </span>
                      </div>
                      {review.comment ? (
                        <p className="text-sm text-zinc-700 whitespace-pre-wrap">
                          {review.comment}
                        </p>
                      ) : (
                        <p className="text-xs italic text-zinc-400">
                          No comment provided.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Activity Audit Log */}
          <aside className="rounded-lg border border-zinc-200 bg-white p-5 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-zinc-500" />
              <h2 className="text-sm font-semibold text-zinc-900">
                Activity Log
              </h2>
            </div>

            {detail.activity.length === 0 ? (
              <p className="text-xs text-zinc-500">No activity recorded.</p>
            ) : (
              <ol className="space-y-4 border-l border-zinc-200 pl-4">
                {detail.activity.map((entry) => (
                  <li key={entry.id} className="relative space-y-0.5">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-zinc-400 bg-white" />
                    <p className="text-xs font-medium text-zinc-900">
                      {formatActivityAction(entry.action)}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {entry.previousStatus
                        ? `${entry.previousStatus} → ${entry.newStatus}`
                        : `Status: ${entry.newStatus}`}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {entry.actorName ?? "User"} ·{" "}
                      {formatDateTime(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      )}

      {activeDialog ? (
        <ConfirmDialog
          open={confirmAction !== null}
          title={activeDialog.title}
          description={activeDialog.description}
          confirmLabel={activeDialog.confirmLabel}
          confirmVariant={activeDialog.variant}
          loading={transitioning}
          commentLabel={
            activeDialog.hasComment ? "Reviewer Comment (Optional)" : undefined
          }
          commentValue={decisionComment}
          onCommentChange={setDecisionComment}
          onConfirm={() => void executeTransition()}
          onClose={() => {
            if (!transitioning) {
              setConfirmAction(null);
            }
          }}
        />
      ) : null}
    </div>
  );
}
