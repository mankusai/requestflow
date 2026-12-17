import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { ReviewerDashboard } from "@/components/dashboard/reviewer-dashboard";
import { AppShell } from "@/components/layout/app-shell";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePageAuth } from "@/lib/services/page-auth";
import {
  listRequestsForUser,
  listReviewerHistory,
} from "@/lib/services/request-service";
import type { ReviewerDashboardStats } from "@/types/request";

export const dynamic = "force-dynamic";

export default async function ReviewerPage() {
  const { supabase, user } = await requirePageAuth("/reviewer");

  if (user.role !== "reviewer") {
    return (
      <AppShell user={user}>
        <Breadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "Reviewer Queue" },
          ]}
        />
        <EmptyState
          icon={ShieldAlert}
          title="Reviewer Access Required"
          description="Only accounts assigned the Reviewer role can access the approval queue and review history."
          action={
            <Link href="/dashboard">
              <Button variant="primary" size="md">
                Return to Dashboard
              </Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  const [{ requests, stats }, history] = await Promise.all([
    listRequestsForUser(supabase, user, {
      sortBy: "updatedAt",
      sortOrder: "desc",
    }),
    listReviewerHistory(supabase, user),
  ]);

  return (
    <AppShell user={user}>
      <Breadcrumbs
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Reviewer Queue" },
        ]}
      />
      <ReviewerDashboard
        initialRequests={requests}
        initialStats={stats as ReviewerDashboardStats}
        initialHistory={history}
      />
    </AppShell>
  );
}
