"use client";

import {
  CheckCircle2,
  Clock,
  FileEdit,
  FilePlus2,
  Layers,
  XCircle,
  Ban,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/dashboard/stat-card";
import { RequestsTable } from "@/components/requests/requests-table";
import { Button } from "@/components/ui/button";
import type { CreatorDashboardStats, RequestRecord } from "@/types/request";

interface CreatorDashboardProps {
  initialRequests: RequestRecord[];
  initialStats: CreatorDashboardStats;
}

export function CreatorDashboard({
  initialRequests,
  initialStats,
}: CreatorDashboardProps) {
  const [requests, setRequests] = useState<RequestRecord[]>(initialRequests);
  const [stats, setStats] = useState<CreatorDashboardStats>(initialStats);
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
        data?: {
          requests: RequestRecord[];
          stats: CreatorDashboardStats;
        };
        error?: { message?: string };
      };

      if (!response.ok || !payload.success || !payload.data) {
        setError(payload.error?.message ?? "Failed to refresh requests.");
        return;
      }

      setRequests(payload.data.requests);
      setStats(payload.data.stats);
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
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
            Creator Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Create, manage, and track your business requests through review.
          </p>
        </div>

        <Link href="/requests/new">
          <Button variant="primary" size="md">
            <FilePlus2 className="h-4 w-4" />
            Create Request
          </Button>
        </Link>
      </div>

      {/* KPI cards sourced directly from database */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Total Requests" value={stats.total} icon={Layers} />
        <StatCard label="Drafts" value={stats.draft} icon={FileEdit} />
        <StatCard label="Submitted" value={stats.submitted} icon={Clock} />
        <StatCard
          label="Approved"
          value={stats.approved}
          icon={CheckCircle2}
        />
        <StatCard label="Rejected" value={stats.rejected} icon={XCircle} />
        <StatCard label="Cancelled" value={stats.cancelled} icon={Ban} />
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900">
            Recent Requests
          </h2>
          {loading ? (
            <span className="text-xs text-zinc-500">Updating...</span>
          ) : null}
        </div>

        {error ? (
          <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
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
          emptyTitle="No requests yet"
          emptyDescription={
            search || statusFilter
              ? "No requests match your current search or filter."
              : "Start by creating a draft request or extracting fields from plain text."
          }
          emptyAction={
            !search && !statusFilter ? (
              <Link href="/requests/new">
                <Button variant="primary" size="sm">
                  <FilePlus2 className="h-3.5 w-3.5" />
                  Create Request
                </Button>
              </Link>
            ) : undefined
          }
        />
      </section>
    </div>
  );
}
