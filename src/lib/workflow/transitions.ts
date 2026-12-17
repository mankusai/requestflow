import type { RequestStatus, UserRole } from "@/types/request";

export const REQUEST_STATUSES: readonly RequestStatus[] = [
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;

export const USER_ROLES: readonly UserRole[] = ["creator", "reviewer"] as const;

interface TransitionRule {
  allowedRoles: readonly UserRole[];
  description: string;
}

const TRANSITION_TABLE: Record<
  RequestStatus,
  Partial<Record<RequestStatus, TransitionRule>>
> = {
  Draft: {
    Submitted: {
      allowedRoles: ["creator"],
      description: "Submit draft request for review",
    },
    Cancelled: {
      allowedRoles: ["creator"],
      description: "Cancel draft request",
    },
  },
  Submitted: {
    Approved: {
      allowedRoles: ["reviewer"],
      description: "Approve submitted request",
    },
    Rejected: {
      allowedRoles: ["reviewer"],
      description: "Reject submitted request",
    },
    Cancelled: {
      allowedRoles: ["creator"],
      description: "Cancel submitted request before review",
    },
  },
  Approved: {},
  Rejected: {},
  Cancelled: {},
};

export interface TransitionValidationResult {
  valid: boolean;
  code?: "INVALID_TRANSITION" | "FORBIDDEN_ROLE";
  statusCode?: 403 | 409;
  message?: string;
}

/**
 * Centralized workflow validation enforcing both valid state machine transitions
 * and role-based permissions. All API routes and services must rely on this function
 * rather than client-side checks.
 */
export function validateStatusTransition(
  currentStatus: RequestStatus,
  newStatus: RequestStatus,
  userRole: UserRole
): TransitionValidationResult {
  if (!REQUEST_STATUSES.includes(currentStatus) || !REQUEST_STATUSES.includes(newStatus)) {
    return {
      valid: false,
      code: "INVALID_TRANSITION",
      statusCode: 409,
      message: "Unsupported request status.",
    };
  }

  if (!USER_ROLES.includes(userRole)) {
    return {
      valid: false,
      code: "FORBIDDEN_ROLE",
      statusCode: 403,
      message: "Your account role is not authorized for this action.",
    };
  }

  if (currentStatus === newStatus) {
    return {
      valid: false,
      code: "INVALID_TRANSITION",
      statusCode: 409,
      message: `This request is already in "${currentStatus}" status.`,
    };
  }

  if (currentStatus === "Approved" || currentStatus === "Rejected") {
    return {
      valid: false,
      code: "INVALID_TRANSITION",
      statusCode: 409,
      message: `${currentStatus} requests are finalized and cannot transition to "${newStatus}".`,
    };
  }

  if (currentStatus === "Cancelled") {
    return {
      valid: false,
      code: "INVALID_TRANSITION",
      statusCode: 409,
      message: "Cancelled requests cannot be modified or transitioned.",
    };
  }

  const rule = TRANSITION_TABLE[currentStatus][newStatus];
  if (!rule) {
    return {
      valid: false,
      code: "INVALID_TRANSITION",
      statusCode: 409,
      message: `Requests cannot transition from "${currentStatus}" to "${newStatus}".`,
    };
  }

  if (!rule.allowedRoles.includes(userRole)) {
    const requiredRoleLabel = rule.allowedRoles.join(" or ");
    return {
      valid: false,
      code: "FORBIDDEN_ROLE",
      statusCode: 403,
      message: `Only a ${requiredRoleLabel} can transition a request from "${currentStatus}" to "${newStatus}".`,
    };
  }

  return { valid: true };
}

export function getAllowedNextStatuses(
  currentStatus: RequestStatus,
  userRole: UserRole
): RequestStatus[] {
  const transitions = TRANSITION_TABLE[currentStatus];
  if (!transitions) return [];

  return (Object.keys(transitions) as RequestStatus[]).filter((targetStatus) =>
    transitions[targetStatus]?.allowedRoles.includes(userRole)
  );
}
