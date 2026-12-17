import { CreatorDashboard } from "@/components/dashboard/creator-dashboard";
import { ReviewerDashboard } from "@/components/dashboard/reviewer-dashboard";
import { AppShell } from "@/components/layout/app-shell";
import { requirePageAuth } from "@/lib/services/page-auth";
import {
  listRequestsForUser,
  listReviewerHistory,
} from "@/lib/services/request-service";
import type {
  CreatorDashboardStats,
  ReviewerDashboardStats,
} from "@/types/request";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { supabase, user } = await requirePageAuth("/dashboard");

  const { requests, stats } = await listRequestsForUser(supabase, user, {
    sortBy: "updatedAt",
    sortOrder: "desc",
  });

  if (user.role === "reviewer") {
    const history = await listReviewerHistory(supabase, user);
    return (
      <AppShell user={user}>
        <ReviewerDashboard
          initialRequests={requests}
          initialStats={stats as ReviewerDashboardStats}
          initialHistory={history}
        />
      </AppShell>
    );
  }

  return (
    <AppShell user={user}>
      <CreatorDashboard
        initialRequests={requests}
        initialStats={stats as CreatorDashboardStats}
      />
    </AppShell>
  );
}
