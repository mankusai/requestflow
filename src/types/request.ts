export type UserRole = "creator" | "reviewer";

export type RequestStatus =
  | "Draft"
  | "Submitted"
  | "Approved"
  | "Rejected"
  | "Cancelled";

export type ReviewDecision = "Approved" | "Rejected" | "Comment";

export interface ProfileRecord {
  id: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface RequestRecord {
  id: string;
  title: string;
  description: string;
  category: string | null;
  quantity: number | null;
  estimatedBudget: number | null;
  currency: string | null;
  reason: string | null;
  aiExtracted: boolean;
  status: RequestStatus;
  createdBy: string;
  creatorName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RequestReviewRecord {
  id: string;
  requestId: string;
  reviewerId: string;
  reviewerName?: string;
  decision: ReviewDecision;
  comment: string | null;
  createdAt: string;
}

export interface RequestActivityRecord {
  id: string;
  requestId: string;
  actorId: string;
  actorName?: string;
  action: string;
  previousStatus: RequestStatus | null;
  newStatus: RequestStatus;
  createdAt: string;
}

export interface RequestDetail extends RequestRecord {
  reviews: RequestReviewRecord[];
  activity: RequestActivityRecord[];
}

export interface CreatorDashboardStats {
  total: number;
  draft: number;
  submitted: number;
  approved: number;
  rejected: number;
  cancelled: number;
}

export interface ReviewerDashboardStats {
  pending: number;
  approved: number;
  rejected: number;
  totalReviewed: number;
}

export interface ExtractedRequestData {
  title: string | null;
  description: string | null;
  category: string | null;
  quantity: number | null;
  estimatedBudget: number | null;
  currency: string | null;
  reason: string | null;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
