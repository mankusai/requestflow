import { AppShell } from "@/components/layout/app-shell";
import { RequestsPageClient } from "@/components/requests/requests-page-client";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { requirePageAuth } from "@/lib/services/page-auth";
import { listRequestsForUser } from "@/lib/services/request-service";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const { supabase, user } = await requirePageAuth("/requests");

  const { requests } = await listRequestsForUser(supabase, user, {
    sortBy: "updatedAt",
    sortOrder: "desc",
  });

  return (
    <AppShell user={user}>
      <Breadcrumbs
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Requests" },
        ]}
      />
      <RequestsPageClient initialRequests={requests} userRole={user.role} />
    </AppShell>
  );
}
