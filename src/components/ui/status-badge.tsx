import type { RequestStatus, ReviewDecision, UserRole } from "@/types/request";

const STATUS_STYLES: Record<RequestStatus, string> = {
  Draft: "bg-zinc-100 text-zinc-700 border-zinc-200",
  Submitted: "bg-amber-50 text-amber-800 border-amber-200",
  Approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Rejected: "bg-rose-50 text-rose-800 border-rose-200",
  Cancelled: "bg-stone-100 text-stone-600 border-stone-200",
};

const DOT_STYLES: Record<RequestStatus, string> = {
  Draft: "bg-zinc-400",
  Submitted: "bg-amber-500",
  Approved: "bg-emerald-500",
  Rejected: "bg-rose-500",
  Cancelled: "bg-stone-400",
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[status]}`} />
      {status}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const isReviewer = role === "reviewer";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        isReviewer
          ? "bg-slate-100 text-slate-800 border-slate-200"
          : "bg-zinc-100 text-zinc-700 border-zinc-200"
      }`}
    >
      {isReviewer ? "Reviewer" : "Creator"}
    </span>
  );
}

export function DecisionBadge({ decision }: { decision: ReviewDecision }) {
  const styleMap: Record<ReviewDecision, string> = {
    Approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Rejected: "bg-rose-50 text-rose-800 border-rose-200",
    Comment: "bg-zinc-100 text-zinc-700 border-zinc-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${styleMap[decision]}`}
    >
      {decision}
    </span>
  );
}
