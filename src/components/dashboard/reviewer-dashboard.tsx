"use client";

import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Inbox,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/dashboard/stat-card";
import { RequestsTable } from "@/components/requests/requests-table";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { DecisionBadge } from "@/components/ui/status-badge";
import { formatBudget, formatDate, formatDateTime } from "@/lib/utils/format";
import type {
  RequestRecord,
  RequestReviewRecord,
  ReviewerDashboardStats,
} from "@/types/request";

interface ReviewerDashboardProps {
  initialRequests: RequestRecord[];
  initialStats: ReviewerDashboardStats;
  initialHistory: RequestReviewRecord[];
  showFullQueueTable?: boolean;
}

export function ReviewerDashboard({
  initialRequests,
  initialStats,
  initialHistory,
  showFullQueueTable = true,
}: ReviewerDashboardProps) {
  const [requests, setRequests] = useState<RequestRecord[]>(initialRequests);
  const [pendingRequests, setPendingRequests] = useState<RequestRecord[]>(() =>
    initialRequests.filter((r) => r.status === "Submitted")
  );
  const [stats, setStats] = useState<ReviewerDashboardStats>(initialStats);
  const [history, setHistory] = useState<RequestReviewRecord[]>(initialHistory);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState<
    "updatedAt" | "createdAt" | "title" | "status"
  >("updatedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const [dialogState, setDialogState] = useState<{
    open: boolean;
    action: "approve" | "reject";
    request: RequestRecord | null;
  }>({ open: false, action: "approve", request: null });
  const [comment, setComment] = useState("");
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const refreshPendingQueue = useCallback(async () => {
    try {
      const response = await fetch(
        "/api/requests?status=Submitted&sortBy=updatedAt&sortOrder=desc"
      );
      const payload = (await response.json()) as {
        success: boolean;
        data?: { requests: RequestRecord[] };
      };
      if (response.ok && payload.success && payload.data) {
        setPendingRequests(payload.data.requests);
      }
    } catch {
      // Lower table error state covers connectivity failures
    }
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      params.set("sortBy", sortBy);
      params.set("sortOrder", sortOrder);

      const response = await fetch(`/api/requests?${params.toString()}`);
      const payload = (await response.json()) as {
        success: boolean;
        data?: {
          requests: RequestRecord[];
          stats: ReviewerDashboardStats;
        };
        error?: { message?: string };
      };

      if (!response.ok || !payload.success || !payload.data) {
        setError(payload.error?.message ?? "Failed to load review queue.");
        return;
      }

      setRequests(payload.data.requests);
      setStats(payload.data.stats);
    } catch {
      setError("Network error while refreshing review queue.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    if (!hasInteracted) return;
    const timer = setTimeout(() => {
      void refreshData();
    }, 200);
    return () => clearTimeout(timer);
  }, [hasInteracted, refreshData]);

  async function handleConfirmDecision() {
    if (!dialogState.request) return;
    setSubmittingDecision(true);
    setError(null);
    const targetId = dialogState.request.id;
    const endpoint =
      dialogState.action === "approve"
        ? `/api/requests/${targetId}/approve`
        : `/api/requests/${targetId}/reject`;

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: comment.trim() || null }),
      });

      const payload = (await response.json()) as {
        success: boolean;
        data?: RequestRecord;
        error?: { message?: string };
      };

      if (!response.ok || !payload.success) {
        setError(payload.error?.message ?? "Failed to submit review decision.");
        return;
      }

      setDialogState({ open: false, action: "approve", request: null });
      setComment("");

      // Optimistically update history with the new review entry and refresh DB counts
      setHistory((prev) => [
        {
          id: `${targetId}-${Date.now()}`,
          requestId: targetId,
          reviewerId: "",
          reviewerName: "You",
          decision: dialogState.action === "approve" ? "Approved" : "Rejected",
          comment: comment.trim() || null,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      await Promise.all([refreshData(), refreshPendingQueue()]);
    } catch {
      setError("Network error while processing review decision.");
    } finally {
      setSubmittingDecision(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
          Reviewer Dashboard
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Review submitted requests, record approval decisions, and audit review
          history.
        </p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Pending Review" value={stats.pending} icon={Clock} />
        <StatCard label="Approved" value={stats.approved} icon={CheckCircle2} />
        <StatCard label="Rejected" value={stats.rejected} icon={XCircle} />
        <StatCard
          label="Total Reviewed"
          value={stats.totalReviewed}
          icon={ClipboardCheck}
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
        >
          {error}
        </div>
      ) : null}

      {/* Pending Review Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900">
            Pending Review Queue ({pendingRequests.length})
          </h2>
          {loading ? (
            <span className="text-xs text-zinc-500">Refreshing...</span>
          ) : null}
        </div>

        {pendingRequests.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No pending requests"
            description="All submitted requests have been reviewed."
          />
        ) : (
          <>
            <div className="hidden md:block overflow-hidden rounded-lg border border-zinc-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                    <tr>
                      <th className="px-4 py-3">Request</th>
                      <th className="px-4 py-3">Creator</th>
                      <th className="px-4 py-3">Budget</th>
                      <th className="px-4 py-3">Submitted</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {pendingRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-zinc-50/70">
                        <td className="px-4 py-3 max-w-sm">
                          <Link
                            href={`/requests/${req.id}`}
                            className="font-medium text-zinc-900 hover:underline block truncate"
                          >
                            {req.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-zinc-500 truncate">
                            {req.description}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-700 whitespace-nowrap">
                          {req.creatorName ?? "Creator"}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-700 whitespace-nowrap">
                          {req.estimatedBudget !== null
                            ? formatBudget(req.estimatedBudget, req.currency)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap">
                          {formatDate(req.updatedAt)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/requests/${req.id}`}
                              className="inline-flex h-8 items-center rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                            >
                              Details
                            </Link>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setComment("");
                                setDialogState({
                                  open: true,
                                  action: "approve",
                                  request: req,
                                });
                              }}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setComment("");
                                setDialogState({
                                  open: true,
                                  action: "reject",
                                  request: req,
                                });
                              }}
                            >
                              Reject
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-3 md:hidden">
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3"
                >
                  <div>
                    <Link
                      href={`/requests/${req.id}`}
                      className="text-sm font-semibold text-zinc-900 hover:underline block"
                    >
                      {req.title}
                    </Link>
                    <p className="mt-1 text-xs text-zinc-500 line-clamp-2">
                      {req.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                    <span>By {req.creatorName ?? "Creator"}</span>
                    {req.estimatedBudget !== null ? (
                      <span>
                        {formatBudget(req.estimatedBudget, req.currency)}
                      </span>
                    ) : null}
                    <span>Submitted {formatDate(req.updatedAt)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      href={`/requests/${req.id}`}
                      className="inline-flex h-8 items-center rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      Details
                    </Link>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setComment("");
                        setDialogState({
                          open: true,
                          action: "approve",
                          request: req,
                        });
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setComment("");
                        setDialogState({
                          open: true,
                          action: "reject",
                          request: req,
                        });
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {showFullQueueTable ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-900">
            All Submitted &amp; Reviewed Requests
          </h2>
          <RequestsTable
            requests={requests}
            search={search}
            onSearchChange={(v) => {
              setHasInteracted(true);
              setSearch(v);
            }}
            statusFilter={statusFilter}
            onStatusFilterChange={(v) => {
              setHasInteracted(true);
              setStatusFilter(v);
            }}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSortChange={(col, ord) => {
              setHasInteracted(true);
              setSortBy(col);
              setSortOrder(ord);
            }}
            availableStatuses={["Submitted", "Approved", "Rejected", "Cancelled"]}
            showCreatorColumn
            emptyTitle="No requests in queue"
            emptyDescription="Requests will appear here once creators submit drafts."
          />
        </section>
      ) : null}

      {/* Review History */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-900">Review History</h2>
        {history.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No review history yet"
            description="Approvals, rejections, and reviewer comments will be logged here."
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                  <tr>
                    <th className="px-4 py-3">Decision</th>
                    <th className="px-4 py-3">Reviewer</th>
                    <th className="px-4 py-3">Comment</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3 text-right">Request</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <DecisionBadge decision={item.decision} />
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-700 whitespace-nowrap">
                        {item.reviewerName ?? "Reviewer"}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600 max-w-md truncate">
                        {item.comment ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/requests/${item.requestId}`}
                          className="text-xs font-medium text-zinc-700 hover:text-zinc-900 hover:underline"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={dialogState.open}
        title={
          dialogState.action === "approve"
            ? "Approve Request"
            : "Reject Request"
        }
        description={
          dialogState.action === "approve"
            ? `Confirm approval for "${dialogState.request?.title ?? ""}". Approved requests are final and cannot be cancelled.`
            : `Confirm rejection for "${dialogState.request?.title ?? ""}". Rejected requests are final.`
        }
        confirmLabel={
          dialogState.action === "approve"
            ? "Confirm Approval"
            : "Confirm Rejection"
        }
        confirmVariant={dialogState.action === "reject" ? "danger" : "primary"}
        loading={submittingDecision}
        commentLabel="Reviewer Comment (Optional)"
        commentValue={comment}
        onCommentChange={setComment}
        onConfirm={() => void handleConfirmDecision()}
        onClose={() => {
          if (!submittingDecision) {
            setDialogState({ open: false, action: "approve", request: null });
          }
        }}
      />
    </div>
  );
}
