import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/api/response";

const mockRequireAuth = vi.fn();
const mockCreateDraft = vi.fn();
const mockTransition = vi.fn();
const mockAddFeedback = vi.fn();
const mockExtract = vi.fn();

vi.mock("@/lib/services/auth-service", () => ({
  requireAuthenticatedContext: () => mockRequireAuth(),
}));

vi.mock("@/lib/services/request-service", () => ({
  listRequestsForUser: vi.fn(),
  createDraftRequest: (...args: unknown[]) => mockCreateDraft(...args),
  transitionRequestStatus: (...args: unknown[]) => mockTransition(...args),
  getRequestDetailById: vi.fn(),
  updateDraftRequest: vi.fn(),
  addReviewerFeedback: (...args: unknown[]) => mockAddFeedback(...args),
}));

vi.mock("@/lib/ai/extract-request", () => ({
  extractStructuredRequest: (...args: unknown[]) => mockExtract(...args),
}));

import { POST as aiExtractHandler } from "@/app/api/ai/extract/route";
import { POST as createRequestHandler } from "@/app/api/requests/route";
import { PATCH as approveHandler } from "@/app/api/requests/[id]/approve/route";
import { PATCH as cancelHandler } from "@/app/api/requests/[id]/cancel/route";
import { PATCH as rejectHandler } from "@/app/api/requests/[id]/reject/route";
import { POST as reviewFeedbackHandler } from "@/app/api/requests/[id]/review/route";
import { PATCH as submitHandler } from "@/app/api/requests/[id]/submit/route";

describe("REST API route handler security and validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireAuth.mockRejectedValue(
      new AppError("UNAUTHORIZED", "Authentication required.", 401)
    );

    const req = new NextRequest("http://localhost/api/requests", {
      method: "POST",
      body: JSON.stringify({
        title: "Test Request",
        description: "Long enough description for request.",
      }),
    });

    const res = await createRequestHandler(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 422 when required fields are missing", async () => {
    mockRequireAuth.mockResolvedValue({
      supabase: {},
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        role: "creator",
        fullName: "Creator",
        email: "creator@test.com",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });

    const req = new NextRequest("http://localhost/api/requests", {
      method: "POST",
      body: JSON.stringify({ title: "Hi" }),
    });

    const res = await createRequestHandler(req);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 when request ID is not a valid UUID", async () => {
    mockRequireAuth.mockResolvedValue({
      supabase: {},
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        role: "creator",
        fullName: "Creator",
        email: "creator@test.com",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });

    const req = new NextRequest("http://localhost/api/requests/not-a-uuid/submit", {
      method: "PATCH",
    });

    const res = await submitHandler(req, {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_ID");
  });

  it("surfaces 403 FORBIDDEN_ROLE when creator tries to approve via API", async () => {
    mockRequireAuth.mockResolvedValue({
      supabase: {},
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        role: "creator",
        fullName: "Creator",
        email: "creator@test.com",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });
    mockTransition.mockRejectedValue(
      new AppError("FORBIDDEN_ROLE", "Only reviewers can approve.", 403)
    );

    const req = new NextRequest(
      "http://localhost/api/requests/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/approve",
      {
        method: "PATCH",
      }
    );

    const res = await approveHandler(req, {
      params: Promise.resolve({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      }),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("FORBIDDEN_ROLE");
  });

  it("creates a draft when only required fields are supplied", async () => {
    mockRequireAuth.mockResolvedValue({
      supabase: {},
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        role: "creator",
        fullName: "Creator",
        email: "creator@test.com",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });
    mockCreateDraft.mockResolvedValue({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      title: "Ergonomic Chairs",
      description: "Order 5 ergonomic office chairs for engineering.",
      status: "Draft",
    });

    const req = new NextRequest("http://localhost/api/requests", {
      method: "POST",
      body: JSON.stringify({
        title: "Ergonomic Chairs",
        description: "Order 5 ergonomic office chairs for engineering.",
      }),
    });

    const res = await createRequestHandler(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("Draft");
  });

  it("supports reviewer reject, creator cancel, reviewer feedback, and AI extract", async () => {
    mockRequireAuth.mockResolvedValue({
      supabase: {},
      user: {
        id: "33333333-3333-4333-8333-333333333333",
        role: "reviewer",
        fullName: "Reviewer",
        email: "reviewer@test.com",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });

    mockTransition.mockResolvedValue({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      status: "Rejected",
    });
    const rejectRes = await rejectHandler(
      new NextRequest(
        "http://localhost/api/requests/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/reject",
        { method: "PATCH", body: JSON.stringify({ comment: "Exceeds Q2 budget" }) }
      ),
      { params: Promise.resolve({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }) }
    );
    expect(rejectRes.status).toBe(200);

    mockTransition.mockResolvedValue({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      status: "Cancelled",
    });
    const cancelRes = await cancelHandler(
      new NextRequest(
        "http://localhost/api/requests/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cancel",
        { method: "PATCH" }
      ),
      { params: Promise.resolve({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }) }
    );
    expect(cancelRes.status).toBe(200);

    mockAddFeedback.mockResolvedValue({
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      decision: "Comment",
      comment: "Please attach vendor quote.",
    });
    const feedbackRes = await reviewFeedbackHandler(
      new NextRequest(
        "http://localhost/api/requests/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/review",
        { method: "POST", body: JSON.stringify({ comment: "Please attach vendor quote." }) }
      ),
      { params: Promise.resolve({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }) }
    );
    expect(feedbackRes.status).toBe(201);

    mockExtract.mockResolvedValue({
      title: "Laptop Purchase Request",
      description: "Purchase 10 laptops for the development team.",
      category: "Equipment",
      quantity: 10,
      estimatedBudget: 500000,
      currency: "INR",
      reason: "Required for next project.",
    });
    const extractRes = await aiExtractHandler(
      new NextRequest("http://localhost/api/ai/extract", {
        method: "POST",
        body: JSON.stringify({
          text: "We need 10 laptops for the dev team with a 5 lakh INR budget.",
        }),
      })
    );
    expect(extractRes.status).toBe(200);
    const extractJson = await extractRes.json();
    expect(extractJson.data.quantity).toBe(10);
  });
});
