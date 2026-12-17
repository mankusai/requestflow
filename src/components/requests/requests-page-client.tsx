"use client";

import { FilePlus2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RequestsTable } from "@/components/requests/requests-table";
import { Button } from "@/components/ui/button";
import type { RequestRecord, UserRole } from "@/types/request";

interface RequestsPageClientProps {
  initialRequests: RequestRecord[];
  userRole: UserRole;
}

export function RequestsPageClient({
  initialRequests,
  userRole,
}: RequestsPageClientProps) {
  const [requests, setRequests] = useState<RequestRecord[]>(initialRequests);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState<
    "updatedAt" | "createdAt" | "title" | "status"
  >("updatedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const fetchRequests = useCallback(async () => {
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
        data?: { requests: RequestRecord[] };
        error?: { message?: string };
      };

      if (!response.ok || !payload.success || !payload.data) {
        setError(payload.error?.message ?? "Failed to fetch requests.");
        return;
      }

      setRequests(payload.data.requests);
    } catch {
      setError("Network error while loading requests.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    if (!hasInteracted) return;
    const timer = setTimeout(() => {
      void fetchRequests();
    }, 200);
    return () => clearTimeout(timer);
  }, [hasInteracted, fetchRequests]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
            {userRole === "reviewer" ? "All Requests" : "My Requests"}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {userRole === "reviewer"
              ? "Browse submitted, approved, rejected, and cancelled requests."
              : "Manage all draft, submitted, and finalized requests."}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {loading ? (
            <span className="text-xs text-zinc-500">Updating...</span>
          ) : null}
          {userRole === "creator" ? (
            <Link href="/requests/new">
              <Button variant="primary" size="md">
                <FilePlus2 className="h-4 w-4" />
                New Request
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {error}
        </div>
      ) : null}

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
        availableStatuses={
          userRole === "reviewer"
            ? ["Submitted", "Approved", "Rejected", "Cancelled"]
            : ["Draft", "Submitted", "Approved", "Rejected", "Cancelled"]
        }
        showCreatorColumn={userRole === "reviewer"}
        emptyTitle="No requests found"
        emptyDescription={
          userRole === "creator"
            ? "Create your first request to get started."
            : "No submitted requests match your current filter."
        }
        emptyAction={
          userRole === "creator" && !search && !statusFilter ? (
            <Link href="/requests/new">
              <Button variant="primary" size="sm">
                <FilePlus2 className="h-3.5 w-3.5" />
                New Request
              </Button>
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}
