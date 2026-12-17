import type { RequestStatus, UserRole } from "@/types/request";

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatBudget(
  amount: number | null,
  currency: string | null
): string {
  if (amount === null || amount === undefined) return "Not specified";
  const formattedNumber = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(amount);
  return currency ? `${currency} ${formattedNumber}` : formattedNumber;
}

export function formatActivityAction(action: string): string {
  const map: Record<string, string> = {
    REQUEST_CREATED: "Created draft",
    DRAFT_UPDATED: "Updated draft details",
    REQUEST_SUBMITTED: "Submitted for review",
    REQUEST_APPROVED: "Approved request",
    REQUEST_REJECTED: "Rejected request",
    REQUEST_CANCELLED: "Cancelled request",
    REVIEW_COMMENT_ADDED: "Added review feedback",
  };
  return map[action] ?? action.replaceAll("_", " ").toLowerCase();
}

export function formatRoleLabel(role: UserRole): string {
  return role === "reviewer" ? "Reviewer" : "Creator";
}

export function getStatusOrderValue(status: RequestStatus): number {
  const order: Record<RequestStatus, number> = {
    Draft: 1,
    Submitted: 2,
    Approved: 3,
    Rejected: 4,
    Cancelled: 5,
  };
  return order[status];
}
