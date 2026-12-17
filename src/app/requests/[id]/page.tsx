import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { RequestDetailView } from "@/components/requests/request-detail-view";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { AppError } from "@/lib/api/response";
import { requirePageAuth } from "@/lib/services/page-auth";
import { getRequestDetailById } from "@/lib/services/request-service";
import { uuidSchema } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

interface RequestDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function RequestDetailPage({
  params,
}: RequestDetailPageProps) {
  const { id } = await params;
  const { supabase, user } = await requirePageAuth(`/requests/${id}`);

  const validId = uuidSchema.safeParse(id);
  if (!validId.success) {
    return (
      <AppShell user={user}>
        <EmptyState
          icon={AlertCircle}
          title="Invalid Request ID"
          description="The requested identifier is not a valid UUID."
          action={
            <Link href="/requests">
              <Button variant="outline" size="md">
                Back to Requests
              </Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  let detail = null;
  let errorMessage: string | null = null;

  try {
    detail = await getRequestDetailById(supabase, user, validId.data);
  } catch (err) {
    errorMessage =
      err instanceof AppError
        ? err.message
        : "Unable to load the requested record.";
  }

  if (!detail) {
    return (
      <AppShell user={user}>
        <Breadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "Requests", href: "/requests" },
            { label: "Unavailable" },
          ]}
        />
        <EmptyState
          icon={AlertCircle}
          title="Request Unavailable"
          description={
            errorMessage ?? "This request does not exist or cannot be accessed."
          }
          action={
            <Link href="/requests">
              <Button variant="outline" size="md">
                Back to Requests
              </Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell user={user}>
      <Breadcrumbs
        items={[
          { label: "Dashboard", href: "/dashboard" },
          {
            label: user.role === "reviewer" ? "Reviewer Queue" : "Requests",
            href: user.role === "reviewer" ? "/reviewer" : "/requests",
          },
          { label: detail.title },
        ]}
      />
      <RequestDetailView
        initialDetail={detail}
        currentUserId={user.id}
        currentUserRole={user.role}
      />
    </AppShell>
  );
}
