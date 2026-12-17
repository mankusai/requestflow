"use client";

import { AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { RoleBadge } from "@/components/ui/status-badge";
import { formatDateTime } from "@/lib/utils/format";
import type { UserRole } from "@/types/request";

interface ProfileClientProps {
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    createdAt: string;
  };
}

export function ProfileClient({ user }: ProfileClientProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(user.fullName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);

    const trimmed = fullName.trim();
    if (trimmed.length < 2 || trimmed.length > 120) {
      setError("Full name must be between 2 and 120 characters.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: trimmed }),
      });

      const payload = (await response.json()) as {
        success: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !payload.success) {
        setError(payload.error?.message ?? "Failed to update profile.");
        return;
      }

      setSavedMsg("Profile updated successfully.");
      router.refresh();
    } catch {
      setError("Network error while updating profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
          Profile &amp; Access
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Manage your display name and inspect your assigned workspace role.
        </p>
      </div>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
          <div>
            <p className="text-sm font-semibold text-zinc-900">
              Account Details
            </p>
            <p className="text-xs text-zinc-500">
              Member since {formatDateTime(user.createdAt)}
            </p>
          </div>
          <RoleBadge role={user.role} />
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {savedMsg ? (
          <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{savedMsg}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="profile-email"
              className="block text-xs font-medium text-zinc-700"
            >
              Email Address
            </label>
            <input
              id="profile-email"
              type="email"
              value={user.email}
              disabled
              className="mt-1.5 h-9 w-full rounded-md border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-500"
            />
          </div>

          <div>
            <label
              htmlFor="profile-fullname"
              className="block text-xs font-medium text-zinc-700"
            >
              Full Name
            </label>
            <input
              id="profile-fullname"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="md" loading={saving}>
              Save Profile
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-zinc-700" />
          <h2 className="text-sm font-semibold text-zinc-900">
            Role Assignment Policy
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-zinc-600">
          All newly registered accounts receive the{" "}
          <span className="font-medium text-zinc-900">Creator</span> role by
          default. For security, users cannot promote themselves to{" "}
          <span className="font-medium text-zinc-900">Reviewer</span> from the
          application UI or client APIs—PostgreSQL triggers and Row Level
          Security enforce this boundary.
        </p>
        <p className="text-xs leading-relaxed text-zinc-600">
          To assign a Reviewer role, an administrator can run{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-mono text-zinc-800">
            node scripts/assign-role.mjs &lt;email&gt; reviewer
          </code>{" "}
          using the server-side{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-mono text-zinc-800">
            SUPABASE_SERVICE_ROLE_KEY
          </code>{" "}
          or update <code className="font-mono">public.profiles.role</code>{" "}
          directly in the Supabase SQL Editor.
        </p>
      </section>
    </div>
  );
}
