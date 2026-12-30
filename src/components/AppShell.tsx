"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Building2,
  HardDrive,
  Home,
  Loader2,
  LogOut,
  Plus,
  Settings,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useToast } from "./Toast";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: Home },
  { href: "/clients", label: "Clients", shortLabel: "Clients", icon: Building2 },
  { href: "/hardware", label: "All Hardware", shortLabel: "Hardware", icon: HardDrive },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
] as const;

interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      showToast("Could not sign out. Please try again.", "error");
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-neutral-950">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-neutral-200 bg-white md:flex print:hidden">
        <div className="flex h-16 items-center border-b border-neutral-200 px-5">
          <Link href="/" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 rounded-md">
            <BrandLogo />
          </Link>
        </div>

        <div className="px-4 pt-5 pb-3">
          <Link
            href="/hardware/new"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Add Hardware
          </Link>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition",
                  active
                    ? "bg-neutral-100 font-semibold text-neutral-950"
                    : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-neutral-950" : "text-neutral-500"
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-neutral-200 p-4">
          <div className="mb-3 rounded-lg bg-neutral-50 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
              Signed in
            </p>
            <p className="mt-0.5 truncate text-xs font-medium text-neutral-900" title={userEmail}>
              {userEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-60"
          >
            {signingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4 shrink-0" />
            )}
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-neutral-200 bg-white px-4 md:hidden print:hidden">
        <Link href="/" className="min-w-0">
          <BrandLogo compact />
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label="Sign out"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-60"
        >
          {signingOut ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LogOut className="h-3.5 w-3.5" />
          )}
          <span>Out</span>
        </button>
      </header>

      {/* Main Content */}
      <div className="md:pl-64 print:pl-0">
        <main className="mx-auto w-full max-w-6xl px-4 py-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 md:py-8 md:pb-10 lg:px-8 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-neutral-200 bg-white pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden print:hidden"
      >
        <MobileTabLink href="/" label="Home" icon={Home} active={isActivePath(pathname, "/")} />
        <MobileTabLink
          href="/clients"
          label="Clients"
          icon={Building2}
          active={isActivePath(pathname, "/clients")}
        />
        <Link
          href="/hardware/new"
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-neutral-950"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-950 text-white">
            <Plus className="h-4 w-4" />
          </span>
          <span>Add</span>
        </Link>
        <MobileTabLink
          href="/hardware"
          label="Hardware"
          icon={HardDrive}
          active={pathname === "/hardware" || (pathname.startsWith("/hardware/") && pathname !== "/hardware/new")}
        />
        <MobileTabLink
          href="/settings"
          label="Settings"
          icon={Settings}
          active={isActivePath(pathname, "/settings")}
        />
      </nav>
    </div>
  );
}

function MobileTabLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-[48px] flex-col items-center justify-center gap-1 text-[11px] transition",
        active ? "font-semibold text-neutral-950" : "font-medium text-neutral-500"
      )}
    >
      <Icon className={cn("h-4 w-4", active ? "text-neutral-950" : "text-neutral-500")} />
      <span>{label}</span>
    </Link>
  );
}
