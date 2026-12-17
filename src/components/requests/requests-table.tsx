"use client";

import { ArrowUpDown, FileText, Search } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatBudget, formatDate } from "@/lib/utils/format";
import type { RequestRecord, RequestStatus } from "@/types/request";

interface RequestsTableProps {
  requests: RequestRecord[];
  search: string;
  onSearchChange: (val: string) => void;
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  sortBy: "updatedAt" | "createdAt" | "title" | "status";
  sortOrder: "asc" | "desc";
  onSortChange: (
    sortBy: "updatedAt" | "createdAt" | "title" | "status",
    sortOrder: "asc" | "desc"
  ) => void;
  availableStatuses?: RequestStatus[];
  showCreatorColumn?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

const DEFAULT_STATUSES: RequestStatus[] = [
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
];

export function RequestsTable({
  requests,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  sortBy,
  sortOrder,
  onSortChange,
  availableStatuses = DEFAULT_STATUSES,
  showCreatorColumn = false,
  emptyTitle = "No requests found",
  emptyDescription = "No requests match your current search or filter criteria.",
  emptyAction,
}: RequestsTableProps) {
  function toggleColumnSort(col: "updatedAt" | "createdAt" | "title" | "status") {
    if (sortBy === col) {
      onSortChange(col, sortOrder === "asc" ? "desc" : "asc");
    } else {
      onSortChange(col, col === "title" || col === "status" ? "asc" : "desc");
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by title, description, or category..."
            className="h-9 w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="h-9 rounded-md border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          >
            <option value="">All statuses</option>
            {availableStatuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort requests"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [col, ord] = e.target.value.split(":") as [
                "updatedAt" | "createdAt" | "title" | "status",
                "asc" | "desc",
              ];
              onSortChange(col, ord);
            }}
            className="h-9 rounded-md border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          >
            <option value="updatedAt:desc">Recently updated</option>
            <option value="createdAt:desc">Newest created</option>
            <option value="createdAt:asc">Oldest created</option>
            <option value="title:asc">Title (A–Z)</option>
            <option value="title:desc">Title (Z–A)</option>
            <option value="status:asc">Status</option>
          </select>
        </div>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-hidden rounded-lg border border-zinc-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort("title")}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                      >
                        Request
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    {showCreatorColumn ? (
                      <th className="px-4 py-3">Creator</th>
                    ) : null}
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Budget</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort("status")}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                      >
                        Status
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort("updatedAt")}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                      >
                        Updated
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {requests.map((req) => (
                    <tr
                      key={req.id}
                      className="hover:bg-zinc-50/80 transition-colors"
                    >
                      <td className="px-4 py-3 max-w-xs">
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
                      {showCreatorColumn ? (
                        <td className="px-4 py-3 text-xs text-zinc-700 whitespace-nowrap">
                          {req.creatorName ?? "Creator"}
                        </td>
                      ) : null}
                      <td className="px-4 py-3 text-xs text-zinc-600 whitespace-nowrap">
                        {req.category ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-700 whitespace-nowrap">
                        {req.estimatedBudget !== null
                          ? formatBudget(req.estimatedBudget, req.currency)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={req.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap">
                        {formatDate(req.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/requests/${req.id}`}
                          className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {requests.map((req) => (
              <Link
                key={req.id}
                href={`/requests/${req.id}`}
                className="block rounded-lg border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900 truncate">
                      {req.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 line-clamp-2">
                      {req.description}
                    </p>
                  </div>
                  <StatusBadge status={req.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                  {showCreatorColumn ? (
                    <span>By {req.creatorName ?? "Creator"}</span>
                  ) : null}
                  {req.category ? <span>{req.category}</span> : null}
                  {req.estimatedBudget !== null ? (
                    <span>
                      {formatBudget(req.estimatedBudget, req.currency)}
                    </span>
                  ) : null}
                  <span>Updated {formatDate(req.updatedAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
