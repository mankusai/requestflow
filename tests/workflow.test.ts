import { describe, expect, it } from "vitest";
import {
  getAllowedNextStatuses,
  validateStatusTransition,
} from "@/lib/workflow/transitions";

describe("validateStatusTransition", () => {
  it("allows creator to submit a Draft", () => {
    expect(validateStatusTransition("Draft", "Submitted", "creator")).toEqual({
      valid: true,
    });
  });

  it("allows creator to cancel a Draft or Submitted request", () => {
    expect(validateStatusTransition("Draft", "Cancelled", "creator")).toEqual({
      valid: true,
    });
    expect(
      validateStatusTransition("Submitted", "Cancelled", "creator")
    ).toEqual({
      valid: true,
    });
  });

  it("allows reviewer to approve or reject a Submitted request", () => {
    expect(
      validateStatusTransition("Submitted", "Approved", "reviewer")
    ).toEqual({
      valid: true,
    });
    expect(
      validateStatusTransition("Submitted", "Rejected", "reviewer")
    ).toEqual({
      valid: true,
    });
  });

  it("rejects creator attempting to approve or reject", () => {
    const approveAttempt = validateStatusTransition(
      "Submitted",
      "Approved",
      "creator"
    );
    expect(approveAttempt.valid).toBe(false);
    expect(approveAttempt.code).toBe("FORBIDDEN_ROLE");
    expect(approveAttempt.statusCode).toBe(403);

    const rejectAttempt = validateStatusTransition(
      "Submitted",
      "Rejected",
      "creator"
    );
    expect(rejectAttempt.valid).toBe(false);
    expect(rejectAttempt.code).toBe("FORBIDDEN_ROLE");
    expect(rejectAttempt.statusCode).toBe(403);
  });

  it("rejects reviewer attempting to submit or cancel requests", () => {
    const submitAttempt = validateStatusTransition(
      "Draft",
      "Submitted",
      "reviewer"
    );
    expect(submitAttempt.valid).toBe(false);
    expect(submitAttempt.code).toBe("FORBIDDEN_ROLE");
    expect(submitAttempt.statusCode).toBe(403);

    const cancelAttempt = validateStatusTransition(
      "Submitted",
      "Cancelled",
      "reviewer"
    );
    expect(cancelAttempt.valid).toBe(false);
    expect(cancelAttempt.code).toBe("FORBIDDEN_ROLE");
    expect(cancelAttempt.statusCode).toBe(403);
  });

  it("forbids cancelling Approved or Rejected requests", () => {
    const cancelApproved = validateStatusTransition(
      "Approved",
      "Cancelled",
      "creator"
    );
    expect(cancelApproved.valid).toBe(false);
    expect(cancelApproved.code).toBe("INVALID_TRANSITION");
    expect(cancelApproved.statusCode).toBe(409);

    const cancelRejected = validateStatusTransition(
      "Rejected",
      "Cancelled",
      "creator"
    );
    expect(cancelRejected.valid).toBe(false);
    expect(cancelRejected.code).toBe("INVALID_TRANSITION");
    expect(cancelRejected.statusCode).toBe(409);
  });

  it("rejects skipping Draft directly to Approved or transitioning out of Cancelled", () => {
    const skipAttempt = validateStatusTransition(
      "Draft",
      "Approved",
      "reviewer"
    );
    expect(skipAttempt.valid).toBe(false);
    expect(skipAttempt.code).toBe("INVALID_TRANSITION");

    const reopenCancelled = validateStatusTransition(
      "Cancelled",
      "Submitted",
      "creator"
    );
    expect(reopenCancelled.valid).toBe(false);
    expect(reopenCancelled.code).toBe("INVALID_TRANSITION");
  });

  it("rejects self-transitions", () => {
    const same = validateStatusTransition("Draft", "Draft", "creator");
    expect(same.valid).toBe(false);
    expect(same.code).toBe("INVALID_TRANSITION");
  });

  it("computes allowed next statuses per role", () => {
    expect(getAllowedNextStatuses("Draft", "creator")).toEqual([
      "Submitted",
      "Cancelled",
    ]);
    expect(getAllowedNextStatuses("Draft", "reviewer")).toEqual([]);
    expect(getAllowedNextStatuses("Submitted", "reviewer")).toEqual([
      "Approved",
      "Rejected",
    ]);
    expect(getAllowedNextStatuses("Approved", "creator")).toEqual([]);
  });
});
