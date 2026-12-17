import { AppShell } from "@/components/layout/app-shell";
import { ProfileClient } from "@/components/profile/profile-client";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { requirePageAuth } from "@/lib/services/page-auth";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { user } = await requirePageAuth("/profile");

  return (
    <AppShell user={user}>
      <Breadcrumbs
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Profile" },
        ]}
      />
      <ProfileClient user={user} />
    </AppShell>
  );
}
