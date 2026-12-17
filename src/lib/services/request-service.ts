import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/api/response";
import type { AuthenticatedUser } from "@/lib/services/auth-service";
import type {
  CreateRequestInput,
  RequestListQuery,
  UpdateDraftRequestInput,
} from "@/lib/validation/schemas";
import { validateStatusTransition } from "@/lib/workflow/transitions";
import type {
  CreatorDashboardStats,
  RequestActivityRecord,
  RequestDetail,
  RequestRecord,
  RequestReviewRecord,
  RequestStatus,
  ReviewDecision,
  ReviewerDashboardStats,
} from "@/types/request";

interface RequestRow {
  id: string;
  title: string;
  description: string;
  category: string | null;
  quantity: number | null;
  estimated_budget: number | string | null;
  currency: string | null;
  reason: string | null;
  ai_extracted: boolean;
  status: RequestStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  creator?: { full_name: string } | Array<{ full_name: string }> | null;
}

interface ReviewRow {
  id: string;
  request_id: string;
  reviewer_id: string;
  decision: ReviewDecision;
  comment: string | null;
  created_at: string;
  reviewer?: { full_name: string } | Array<{ full_name: string }> | null;
}

interface ActivityRow {
  id: string;
  request_id: string;
  actor_id: string;
  action: string;
  previous_status: RequestStatus | null;
  new_status: RequestStatus;
  created_at: string;
  actor?: { full_name: string } | Array<{ full_name: string }> | null;
}

function extractJoinedName(
  relation: { full_name: string } | Array<{ full_name: string }> | null | undefined
): string | undefined {
  if (!relation) return undefined;
  if (Array.isArray(relation)) {
    return relation[0]?.full_name;
  }
  return relation.full_name;
}

export function mapRequestRow(row: RequestRow): RequestRecord {
  const numericBudget =
    row.estimated_budget === null || row.estimated_budget === undefined
      ? null
      : typeof row.estimated_budget === "number"
        ? row.estimated_budget
        : Number(row.estimated_budget);

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    quantity: row.quantity,
    estimatedBudget:
      numericBudget !== null && Number.isFinite(numericBudget) ? numericBudget : null,
    currency: row.currency,
    reason: row.reason,
    aiExtracted: Boolean(row.ai_extracted),
    status: row.status,
    createdBy: row.created_by,
    creatorName: extractJoinedName(row.creator),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReviewRow(row: ReviewRow): RequestReviewRecord {
  return {
    id: row.id,
    requestId: row.request_id,
    reviewerId: row.reviewer_id,
    reviewerName: extractJoinedName(row.reviewer),
    decision: row.decision,
    comment: row.comment,
    createdAt: row.created_at,
  };
}

function mapActivityRow(row: ActivityRow): RequestActivityRecord {
  return {
    id: row.id,
    requestId: row.request_id,
    actorId: row.actor_id,
    actorName: extractJoinedName(row.actor),
    action: row.action,
    previousStatus: row.previous_status,
    newStatus: row.new_status,
    createdAt: row.created_at,
  };
}

const SORT_COLUMN_MAP: Record<RequestListQuery["sortBy"], string> = {
  createdAt: "created_at",
  updatedAt: "updated_at",
  title: "title",
  status: "status",
};

export function computeCreatorStats(
  statuses: Array<{ status: RequestStatus }>
): CreatorDashboardStats {
  const stats: CreatorDashboardStats = {
    total: statuses.length,
    draft: 0,
    submitted: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  };

  for (const item of statuses) {
    if (item.status === "Draft") stats.draft += 1;
    else if (item.status === "Submitted") stats.submitted += 1;
    else if (item.status === "Approved") stats.approved += 1;
    else if (item.status === "Rejected") stats.rejected += 1;
    else if (item.status === "Cancelled") stats.cancelled += 1;
  }

  return stats;
}

export function computeReviewerStats(
  statuses: Array<{ status: RequestStatus }>
): ReviewerDashboardStats {
  let pending = 0;
  let approved = 0;
  let rejected = 0;

  for (const item of statuses) {
    if (item.status === "Submitted") pending += 1;
    else if (item.status === "Approved") approved += 1;
    else if (item.status === "Rejected") rejected += 1;
  }

  return {
    pending,
    approved,
    rejected,
    totalReviewed: approved + rejected,
  };
}

export interface ListRequestsResult {
  requests: RequestRecord[];
  stats: CreatorDashboardStats | ReviewerDashboardStats;
}

export async function listRequestsForUser(
  supabase: SupabaseClient,
  user: AuthenticatedUser,
  query: RequestListQuery
): Promise<ListRequestsResult> {
  // Fetch unfiltered statuses for accurate role-scoped KPI summary counts
  let statsQuery = supabase.from("requests").select("status");
  if (user.role === "creator") {
    statsQuery = statsQuery.eq("created_by", user.id);
  } else {
    statsQuery = statsQuery.neq("status", "Draft");
  }

  const { data: statusRows, error: statsError } = await statsQuery;
  if (statsError) {
    throw new AppError("DATABASE_ERROR", "Failed to load request statistics.", 500);
  }

  const typedStatusRows = (statusRows ?? []) as Array<{ status: RequestStatus }>;
  const stats =
    user.role === "creator"
      ? computeCreatorStats(typedStatusRows)
      : computeReviewerStats(typedStatusRows);

  // Fetch filtered & sorted request list
  let listQuery = supabase
    .from("requests")
    .select(
      "id, title, description, category, quantity, estimated_budget, currency, reason, ai_extracted, status, created_by, created_at, updated_at, creator:profiles!requests_created_by_fkey(full_name)"
    );

  if (user.role === "creator") {
    listQuery = listQuery.eq("created_by", user.id);
  } else {
    listQuery = listQuery.neq("status", "Draft");
  }

  if (query.status) {
    listQuery = listQuery.eq("status", query.status);
  }

  if (query.search && query.search.trim().length > 0) {
    // Strip PostgREST filter delimiters (, ( ) ") and escape LIKE wildcards so arbitrary search input cannot break .or()
    const sanitized = query.search
      .trim()
      .replace(/[,()"]/g, " ")
      .replace(/[%_]/g, "\\$&");
    if (sanitized.trim().length > 0) {
      listQuery = listQuery.or(
        `title.ilike.%${sanitized}%,description.ilike.%${sanitized}%,category.ilike.%${sanitized}%`
      );
    }
  }

  const sortCol = SORT_COLUMN_MAP[query.sortBy];
  listQuery = listQuery.order(sortCol, { ascending: query.sortOrder === "asc" });

  const { data: rows, error: listError } = await listQuery;
  if (listError) {
    throw new AppError("DATABASE_ERROR", "Failed to load requests.", 500);
  }

  return {
    requests: ((rows ?? []) as unknown as RequestRow[]).map(mapRequestRow),
    stats,
  };
}

export async function getRequestDetailById(
  supabase: SupabaseClient,
  user: AuthenticatedUser,
  requestId: string
): Promise<RequestDetail> {
  const { data: row, error } = await supabase
    .from("requests")
    .select(
      "id, title, description, category, quantity, estimated_budget, currency, reason, ai_extracted, status, created_by, created_at, updated_at, creator:profiles!requests_created_by_fkey(full_name)"
    )
    .eq("id", requestId)
    .maybeSingle<RequestRow>();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load request details.", 500);
  }

  if (!row) {
    throw new AppError("REQUEST_NOT_FOUND", "Request not found.", 404);
  }

  if (user.role === "creator" && row.created_by !== user.id) {
    throw new AppError(
      "FORBIDDEN",
      "You do not have permission to view this request.",
      403
    );
  }

  if (user.role === "reviewer" && row.status === "Draft") {
    throw new AppError(
      "FORBIDDEN",
      "Draft requests are private to their creator until submitted.",
      403
    );
  }

  const [{ data: reviewRows, error: reviewErr }, { data: activityRows, error: actErr }] =
    await Promise.all([
      supabase
        .from("request_reviews")
        .select(
          "id, request_id, reviewer_id, decision, comment, created_at, reviewer:profiles!request_reviews_reviewer_id_fkey(full_name)"
        )
        .eq("request_id", requestId)
        .order("created_at", { ascending: false }),
      supabase
        .from("request_activity")
        .select(
          "id, request_id, actor_id, action, previous_status, new_status, created_at, actor:profiles!request_activity_actor_id_fkey(full_name)"
        )
        .eq("request_id", requestId)
        .order("created_at", { ascending: false }),
    ]);

  if (reviewErr || actErr) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load request review and activity history.",
      500
    );
  }

  const mapped = mapRequestRow(row);
  return {
    ...mapped,
    reviews: ((reviewRows ?? []) as unknown as ReviewRow[]).map(mapReviewRow),
    activity: ((activityRows ?? []) as unknown as ActivityRow[]).map(mapActivityRow),
  };
}

export async function createDraftRequest(
  supabase: SupabaseClient,
  user: AuthenticatedUser,
  input: CreateRequestInput
): Promise<RequestRecord> {
  if (user.role !== "creator") {
    throw new AppError(
      "FORBIDDEN_ROLE",
      "Only users with the Creator role can create new requests.",
      403
    );
  }

  const { data: created, error } = await supabase
    .from("requests")
    .insert({
      title: input.title,
      description: input.description,
      category: input.category,
      quantity: input.quantity,
      estimated_budget: input.estimatedBudget,
      currency: input.currency,
      reason: input.reason,
      ai_extracted: input.aiExtracted ?? false,
      status: "Draft",
      created_by: user.id,
    })
    .select(
      "id, title, description, category, quantity, estimated_budget, currency, reason, ai_extracted, status, created_by, created_at, updated_at"
    )
    .single<RequestRow>();

  if (error || !created) {
    throw new AppError("DATABASE_ERROR", "Failed to create draft request.", 500);
  }

  const { error: activityError } = await supabase.from("request_activity").insert({
    request_id: created.id,
    actor_id: user.id,
    action: "REQUEST_CREATED",
    previous_status: null,
    new_status: "Draft",
  });

  if (activityError) {
    throw new AppError(
      "DATABASE_ERROR",
      "Request was created, but failed to log initial activity.",
      500
    );
  }

  return {
    ...mapRequestRow(created),
    creatorName: user.fullName,
  };
}

export async function updateDraftRequest(
  supabase: SupabaseClient,
  user: AuthenticatedUser,
  requestId: string,
  input: UpdateDraftRequestInput
): Promise<RequestRecord> {
  if (user.role !== "creator") {
    throw new AppError(
      "FORBIDDEN_ROLE",
      "Only creators can edit draft requests.",
      403
    );
  }

  const { data: existing, error: fetchError } = await supabase
    .from("requests")
    .select("id, status, created_by")
    .eq("id", requestId)
    .maybeSingle<{ id: string; status: RequestStatus; created_by: string }>();

  if (fetchError) {
    throw new AppError("DATABASE_ERROR", "Failed to verify request.", 500);
  }
  if (!existing) {
    throw new AppError("REQUEST_NOT_FOUND", "Request not found.", 404);
  }
  if (existing.created_by !== user.id) {
    throw new AppError(
      "FORBIDDEN",
      "You can only edit your own draft requests.",
      403
    );
  }
  if (existing.status !== "Draft") {
    throw new AppError(
      "INVALID_TRANSITION",
      `Requests in "${existing.status}" status cannot be edited.`,
      409
    );
  }

  const updatePayload: Record<string, unknown> = {};
  if (input.title !== undefined) updatePayload.title = input.title;
  if (input.description !== undefined) updatePayload.description = input.description;
  if (input.category !== undefined) updatePayload.category = input.category;
  if (input.quantity !== undefined) updatePayload.quantity = input.quantity;
  if (input.estimatedBudget !== undefined) {
    updatePayload.estimated_budget = input.estimatedBudget;
  }
  if (input.currency !== undefined) updatePayload.currency = input.currency;
  if (input.reason !== undefined) updatePayload.reason = input.reason;
  if (input.aiExtracted !== undefined) updatePayload.ai_extracted = input.aiExtracted;

  const { data: updated, error: updateError } = await supabase
    .from("requests")
    .update(updatePayload)
    .eq("id", requestId)
    .eq("status", "Draft")
    .select(
      "id, title, description, category, quantity, estimated_budget, currency, reason, ai_extracted, status, created_by, created_at, updated_at"
    )
    .maybeSingle<RequestRow>();

  if (updateError || !updated) {
    throw new AppError("DATABASE_ERROR", "Failed to update draft request.", 500);
  }

  await supabase.from("request_activity").insert({
    request_id: requestId,
    actor_id: user.id,
    action: "DRAFT_UPDATED",
    previous_status: "Draft",
    new_status: "Draft",
  });

  return {
    ...mapRequestRow(updated),
    creatorName: user.fullName,
  };
}

function mapRpcTransitionError(message: string): AppError {
  if (message.includes("UNAUTHORIZED:")) {
    return new AppError("UNAUTHORIZED", "Authentication required.", 401);
  }
  if (message.includes("NOT_FOUND:")) {
    return new AppError("REQUEST_NOT_FOUND", "Request not found.", 404);
  }
  if (message.includes("FORBIDDEN:")) {
    const clean = message.replace(/^FORBIDDEN:\s*/i, "");
    return new AppError("FORBIDDEN_ROLE", clean, 403);
  }
  if (message.includes("INVALID_TRANSITION:")) {
    const clean = message.replace(/^INVALID_TRANSITION:\s*/i, "");
    return new AppError("INVALID_TRANSITION", clean, 409);
  }
  return new AppError("DATABASE_ERROR", "Unable to complete status transition.", 500);
}

export async function transitionRequestStatus(
  supabase: SupabaseClient,
  user: AuthenticatedUser,
  requestId: string,
  targetStatus: RequestStatus,
  comment?: string | null
): Promise<RequestRecord> {
  const { data: existing, error: fetchError } = await supabase
    .from("requests")
    .select("id, status, created_by")
    .eq("id", requestId)
    .maybeSingle<{ id: string; status: RequestStatus; created_by: string }>();

  if (fetchError) {
    throw new AppError("DATABASE_ERROR", "Failed to inspect request status.", 500);
  }

  if (!existing) {
    throw new AppError("REQUEST_NOT_FOUND", "Request not found.", 404);
  }

  if (user.role === "creator" && existing.created_by !== user.id) {
    throw new AppError(
      "FORBIDDEN",
      "You are not authorized to modify another user's request.",
      403
    );
  }

  const validation = validateStatusTransition(
    existing.status,
    targetStatus,
    user.role
  );

  if (!validation.valid) {
    throw new AppError(
      validation.code ?? "INVALID_TRANSITION",
      validation.message ?? "Invalid status transition.",
      validation.statusCode ?? 409
    );
  }

  const { data: updated, error: rpcError } = await supabase.rpc(
    "transition_request_status",
    {
      p_request_id: requestId,
      p_new_status: targetStatus,
      p_comment: comment ?? null,
    }
  );

  if (rpcError) {
    throw mapRpcTransitionError(rpcError.message);
  }

  if (!updated) {
    throw new AppError(
      "DATABASE_ERROR",
      "Status transition completed without returning the updated request.",
      500
    );
  }

  return mapRequestRow(updated as unknown as RequestRow);
}

export async function addReviewerFeedback(
  supabase: SupabaseClient,
  user: AuthenticatedUser,
  requestId: string,
  comment: string
): Promise<RequestReviewRecord> {
  if (user.role !== "reviewer") {
    throw new AppError(
      "FORBIDDEN_ROLE",
      "Only reviewers can submit review feedback.",
      403
    );
  }

  const { data: existing, error: fetchError } = await supabase
    .from("requests")
    .select("id, status")
    .eq("id", requestId)
    .maybeSingle<{ id: string; status: RequestStatus }>();

  if (fetchError) {
    throw new AppError("DATABASE_ERROR", "Failed to verify request.", 500);
  }

  if (!existing) {
    throw new AppError("REQUEST_NOT_FOUND", "Request not found.", 404);
  }

  if (existing.status === "Draft" || existing.status === "Cancelled") {
    throw new AppError(
      "INVALID_TRANSITION",
      `Review feedback cannot be added to a request in "${existing.status}" status.`,
      409
    );
  }

  const { data: review, error: insertError } = await supabase
    .from("request_reviews")
    .insert({
      request_id: requestId,
      reviewer_id: user.id,
      decision: "Comment",
      comment: comment.trim(),
    })
    .select("id, request_id, reviewer_id, decision, comment, created_at")
    .single<ReviewRow>();

  if (insertError || !review) {
    throw new AppError("DATABASE_ERROR", "Failed to save reviewer feedback.", 500);
  }

  await supabase.from("request_activity").insert({
    request_id: requestId,
    actor_id: user.id,
    action: "REVIEW_COMMENT_ADDED",
    previous_status: existing.status,
    new_status: existing.status,
  });

  return {
    ...mapReviewRow(review),
    reviewerName: user.fullName,
  };
}

export async function listReviewerHistory(
  supabase: SupabaseClient,
  user: AuthenticatedUser
): Promise<RequestReviewRecord[]> {
  if (user.role !== "reviewer") {
    throw new AppError("FORBIDDEN_ROLE", "Reviewer role required.", 403);
  }

  const { data, error } = await supabase
    .from("request_reviews")
    .select(
      "id, request_id, reviewer_id, decision, comment, created_at, reviewer:profiles!request_reviews_reviewer_id_fkey(full_name)"
    )
    .order("created_at", { ascending: false })
    .limit(25);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load review history.", 500);
  }

  return ((data ?? []) as unknown as ReviewRow[]).map(mapReviewRow);
}
