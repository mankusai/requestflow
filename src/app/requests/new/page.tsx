import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { NewRequestClient } from "@/components/requests/new-request-client";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePageAuth } from "@/lib/services/page-auth";

export const dynamic = "force-dynamic";

export default async function NewRequestPage() {
  const { user } = await requirePageAuth("/requests/new");

  return (
    <AppShell user={user}>
      <Breadcrumbs
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Requests", href: "/requests" },
          { label: "New Request" },
        ]}
      />

      {user.role !== "creator" ? (
        <EmptyState
          icon={ShieldAlert}
          title="Creator Role Required"
          description="Accounts assigned the Reviewer role cannot create or submit requests. Switch to the Reviewer Queue to review submitted requests."
          action={
            <Link href="/reviewer">
              <Button variant="primary" size="md">
                Go to Reviewer Queue
              </Button>
            </Link>
          }
        />
      ) : (
        <NewRequestClient />
      )}
    </AppShell>
  );
}
