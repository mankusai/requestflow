import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/api/response";
import type { AuthenticatedUser } from "@/lib/services/auth-service";
import {
  createDraftRequest,
  getRequestDetailById,
  transitionRequestStatus,
} from "@/lib/services/request-service";
import type { RequestStatus } from "@/types/request";

interface StoredRequest {
  id: string;
  title: string;
  description: string;
  category: string | null;
  quantity: number | null;
  estimated_budget: number | null;
  currency: string | null;
  reason: string | null;
  ai_extracted: boolean;
  status: RequestStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

function createMockSupabase(initialRows: StoredRequest[] = []) {
  const requests = new Map<string, StoredRequest>(
    initialRows.map((r) => [r.id, { ...r }])
  );
  const activities: Array<Record<string, unknown>> = [];
  const reviews: Array<Record<string, unknown>> = [];
  let seq = 1;

  const client = {
    from(table: string) {
      if (table === "requests") {
        let eqFilters: Record<string, unknown> = {};
        let pendingInsert: Record<string, unknown> | null = null;

        const builder = {
          insert(payload: Record<string, unknown>) {
            pendingInsert = payload;
            return builder;
          },
          select() {
            return builder;
          },
          eq(col: string, val: unknown) {
            eqFilters[col] = val;
            return builder;
          },
          async single() {
            if (pendingInsert) {
              const id = `00000000-0000-4000-8000-${String(seq++).padStart(
                12,
                "0"
              )}`;
              const now = new Date().toISOString();
              const row: StoredRequest = {
                id,
                title: String(pendingInsert.title),
                description: String(pendingInsert.description),
                category: (pendingInsert.category as string | null) ?? null,
                quantity: (pendingInsert.quantity as number | null) ?? null,
                estimated_budget:
                  (pendingInsert.estimated_budget as number | null) ?? null,
                currency: (pendingInsert.currency as string | null) ?? null,
                reason: (pendingInsert.reason as string | null) ?? null,
                ai_extracted: Boolean(pendingInsert.ai_extracted),
                status: (pendingInsert.status as RequestStatus) ?? "Draft",
                created_by: String(pendingInsert.created_by),
                created_at: now,
                updated_at: now,
              };
              requests.set(id, row);
              return { data: row, error: null };
            }
            return { data: null, error: null };
          },
          async maybeSingle() {
            const id = eqFilters["id"];
            eqFilters = {};
            if (typeof id === "string" && requests.has(id)) {
              return { data: requests.get(id) ?? null, error: null };
            }
            return { data: null, error: null };
          },
        };
        return builder;
      }

      if (table === "request_activity") {
        return {
          async insert(payload: Record<string, unknown>) {
            activities.push(payload);
            return { data: payload, error: null };
          },
          select() {
            return {
              eq() {
                return {
                  async order() {
                    return { data: activities, error: null };
                  },
                };
              },
            };
          },
        };
      }

      if (table === "request_reviews") {
        return {
          select() {
            return {
              eq() {
                return {
                  async order() {
                    return { data: reviews, error: null };
                  },
                };
              },
            };
          },
        };
      }

      throw new Error(`Unexpected table ${table}`);
    },
    async rpc(
      fn: string,
      args: { p_request_id: string; p_new_status: RequestStatus; p_comment?: string | null }
    ) {
      if (fn !== "transition_request_status") {
        throw new Error(`Unexpected rpc ${fn}`);
      }
      const existing = requests.get(args.p_request_id);
      if (!existing) {
        return { data: null, error: { message: "NOT_FOUND: Request does not exist" } };
      }
      const updated: StoredRequest = {
        ...existing,
        status: args.p_new_status,
        updated_at: new Date().toISOString(),
      };
      requests.set(existing.id, updated);
      if (args.p_new_status === "Approved" || args.p_new_status === "Rejected") {
        reviews.push({
          id: `rev-${seq++}`,
          request_id: existing.id,
          decision: args.p_new_status,
          comment: args.p_comment ?? null,
        });
      }
      return { data: updated, error: null };
    },
  };

  return {
    supabase: client as unknown as SupabaseClient,
    requests,
    activities,
    reviews,
  };
}

const creatorA: AuthenticatedUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "creator-a@company.com",
  fullName: "Creator A",
  role: "creator",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const creatorB: AuthenticatedUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "creator-b@company.com",
  fullName: "Creator B",
  role: "creator",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const reviewer: AuthenticatedUser = {
  id: "33333333-3333-4333-8333-333333333333",
  email: "reviewer@company.com",
  fullName: "Reviewer One",
  role: "reviewer",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("Request service business rules & authorization", () => {
  it("allows creator to create draft, submit it, and reviewer to approve it", async () => {
    const { supabase, activities, reviews } = createMockSupabase();

    const draft = await createDraftRequest(supabase, creatorA, {
      title: "Purchase 10 Laptops",
      description: "Purchase 10 developer laptops before the Q2 project kickoff.",
      category: "Equipment",
      quantity: 10,
      estimatedBudget: 500000,
      currency: "INR",
      reason: "Team onboarding",
      aiExtracted: false,
    });

    expect(draft.status).toBe("Draft");
    expect(activities).toHaveLength(1);

    const submitted = await transitionRequestStatus(
      supabase,
      creatorA,
      draft.id,
      "Submitted"
    );
    expect(submitted.status).toBe("Submitted");

    const approved = await transitionRequestStatus(
      supabase,
      reviewer,
      draft.id,
      "Approved",
      "Approved within Q2 budget."
    );
    expect(approved.status).toBe("Approved");
    expect(reviews).toHaveLength(1);

    await expect(
      transitionRequestStatus(supabase, creatorA, draft.id, "Cancelled")
    ).rejects.toMatchObject({
      code: "INVALID_TRANSITION",
      statusCode: 409,
    });
  });

  it("forbids reviewer from creating drafts or viewing unsubmitted drafts", async () => {
    const { supabase } = createMockSupabase();

    await expect(
      createDraftRequest(supabase, reviewer, {
        title: "Unauthorized Draft",
        description: "Reviewers should never create drafts.",
        category: null,
        quantity: null,
        estimatedBudget: null,
        currency: null,
        reason: null,
        aiExtracted: false,
      })
    ).rejects.toBeInstanceOf(AppError);

    const draft = await createDraftRequest(supabase, creatorA, {
      title: "Private Draft",
      description: "Draft description visible only to creator.",
      category: null,
      quantity: null,
      estimatedBudget: null,
      currency: null,
      reason: null,
      aiExtracted: false,
    });

    await expect(
      getRequestDetailById(supabase, reviewer, draft.id)
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      statusCode: 403,
    });
  });

  it("forbids another creator from viewing or cancelling someone else's request", async () => {
    const { supabase } = createMockSupabase();

    const draft = await createDraftRequest(supabase, creatorA, {
      title: "Creator A Request",
      description: "Owned solely by Creator A.",
      category: null,
      quantity: null,
      estimatedBudget: null,
      currency: null,
      reason: null,
      aiExtracted: false,
    });

    await expect(
      getRequestDetailById(supabase, creatorB, draft.id)
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      statusCode: 403,
    });

    await expect(
      transitionRequestStatus(supabase, creatorB, draft.id, "Cancelled")
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      statusCode: 403,
    });
  });

  it("allows creator to cancel submitted request and reviewer to reject submitted request", async () => {
    const { supabase } = createMockSupabase();

    const req1 = await createDraftRequest(supabase, creatorA, {
      title: "Cancellable Request",
      description: "Will be submitted and cancelled before review.",
      category: null,
      quantity: null,
      estimatedBudget: null,
      currency: null,
      reason: null,
      aiExtracted: false,
    });

    await transitionRequestStatus(supabase, creatorA, req1.id, "Submitted");
    const cancelled = await transitionRequestStatus(
      supabase,
      creatorA,
      req1.id,
      "Cancelled"
    );
    expect(cancelled.status).toBe("Cancelled");

    const req2 = await createDraftRequest(supabase, creatorA, {
      title: "Rejectable Request",
      description: "Will be submitted and rejected by reviewer.",
      category: null,
      quantity: null,
      estimatedBudget: null,
      currency: null,
      reason: null,
      aiExtracted: false,
    });

    await transitionRequestStatus(supabase, creatorA, req2.id, "Submitted");
    const rejected = await transitionRequestStatus(
      supabase,
      reviewer,
      req2.id,
      "Rejected",
      "Insufficient justification"
    );
    expect(rejected.status).toBe("Rejected");
  });
});
