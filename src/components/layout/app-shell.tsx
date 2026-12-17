"use client";

import {
  ClipboardCheck,
  FilePlus2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCircle,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { RoleBadge } from "@/components/ui/status-badge";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { UserRole } from "@/types/request";

export interface ShellUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  roles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Requests",
    href: "/requests",
    icon: FileText,
  },
  {
    label: "New Request",
    href: "/requests/new",
    icon: FilePlus2,
    roles: ["creator"],
  },
  {
    label: "Reviewer Queue",
    href: "/reviewer",
    icon: ClipboardCheck,
    roles: ["reviewer"],
  },
  {
    label: "Profile",
    href: "/profile",
    icon: UserCircle,
  },
];

export function AppShell({
  user,
  children,
}: {
  user: ShellUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user.role)
  );

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-zinc-200">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-zinc-200 px-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-zinc-900"
            onClick={() => setMobileOpen(false)}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded border border-zinc-300 bg-zinc-900 text-[11px] font-semibold tracking-tight text-white">
              RF
            </span>
            <span className="text-sm font-semibold tracking-tight">
              RequestFlow
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Primary Navigation">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href === "/requests" &&
                pathname.startsWith("/requests/") &&
                pathname !== "/requests/new");

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-zinc-100 text-zinc-900"
                    : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-zinc-500" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-zinc-200 p-3 space-y-2">
        <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-zinc-900">
              {user.fullName}
            </p>
            <RoleBadge role={user.role} />
          </div>
          <p className="mt-0.5 truncate text-[11px] text-zinc-500">
            {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/30"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-64 max-w-[80vw] h-full">
            {sidebarContent}
          </div>
        </div>
      ) : null}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-zinc-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-zinc-900 lg:hidden">
              RequestFlow
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <UserCircle className="h-4 w-4 text-zinc-500" />
              <span className="hidden sm:inline max-w-[160px] truncate">
                {user.fullName}
              </span>
              <RoleBadge role={user.role} />
            </button>

            {menuOpen ? (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 z-20 mt-1.5 w-52 rounded-md border border-zinc-200 bg-white py-1 shadow-md">
                  <div className="border-b border-zinc-100 px-3 py-2">
                    <p className="truncate text-xs font-semibold text-zinc-900">
                      {user.fullName}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500">
                      {user.email}
                    </p>
                  </div>
                  <Link
                    href="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-50"
                  >
                    <UserCircle className="h-3.5 w-3.5 text-zinc-500" />
                    Profile & Role Info
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5 text-zinc-500" />
                    {loggingOut ? "Signing out..." : "Sign out"}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
