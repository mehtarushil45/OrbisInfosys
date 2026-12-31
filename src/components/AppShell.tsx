"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Building2,
  HardDrive,
  Home,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  UserCircle2,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { PullToRefresh } from "./PullToRefresh";
import { usePortal } from "@/lib/portal-store";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useToast } from "./Toast";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: Home },
  { href: "/clients", label: "Clients", shortLabel: "Clients", icon: Building2 },
  { href: "/hardware", label: "Hardware", shortLabel: "Hardware", icon: HardDrive },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
] as const;

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getMobileHeaderMeta(pathname: string): {
  title: string;
  backHref: string | null;
  isFormRoute: boolean;
} {
  if (pathname === "/") {
    return { title: "Orbis Infosys", backHref: null, isFormRoute: false };
  }
  if (pathname === "/clients") {
    return { title: "Clients", backHref: null, isFormRoute: false };
  }
  if (pathname.startsWith("/clients/") && pathname.endsWith("/print")) {
    const id = pathname.split("/")[2];
    return {
      title: "Summary",
      backHref: id ? `/clients/${id}` : "/clients",
      isFormRoute: false,
    };
  }
  if (pathname.startsWith("/clients/")) {
    return { title: "Client", backHref: "/clients", isFormRoute: false };
  }
  if (pathname === "/hardware") {
    return { title: "Hardware", backHref: null, isFormRoute: false };
  }
  if (pathname === "/hardware/new") {
    return { title: "Add Hardware", backHref: "/hardware", isFormRoute: true };
  }
  if (pathname.startsWith("/hardware/") && pathname.endsWith("/edit")) {
    const id = pathname.split("/")[2];
    return {
      title: "Edit",
      backHref: id ? `/hardware/${id}` : "/hardware",
      isFormRoute: true,
    };
  }
  if (pathname.startsWith("/hardware/")) {
    return { title: "Details", backHref: "/hardware", isFormRoute: false };
  }
  if (pathname === "/settings") {
    return { title: "Settings", backHref: null, isFormRoute: false };
  }
  return { title: "Orbis Infosys", backHref: "/", isFormRoute: false };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { userEmail, refreshing, refresh } = usePortal();
  const { showToast } = useToast();

  const [signingOut, setSigningOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  const mobileMeta = getMobileHeaderMeta(pathname);

  useEffect(() => {
    if (!accountOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [accountOpen]);

  const handleRefresh = useCallback(async () => {
    if (mobileMeta.isFormRoute) return;
    await refresh({ force: true });
  }, [mobileMeta.isFormRoute, refresh]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
    } catch {
      showToast("Could not sign out. Try again.", "error");
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F2F6F7] text-neutral-950">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-neutral-200/80 bg-white/90 backdrop-blur-xl md:flex print:hidden">
        <div className="flex h-16 items-center border-b border-neutral-200/70 px-4">
          <Link href="/" prefetch className="rounded-md focus:outline-none">
            <BrandLogo />
          </Link>
        </div>

        <div className="px-4 pt-5 pb-3">
          <Link
            href="/hardware/new"
            prefetch
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#06323B] to-[#0B5563] px-4 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(6,50,59,0.22)] transition hover:opacity-95"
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
                prefetch
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
                  active
                    ? "bg-[#0B5563]/10 font-semibold text-[#06323B]"
                    : "font-medium text-neutral-600 hover:bg-neutral-100/80 hover:text-neutral-950"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-[#0B5563]" : "text-neutral-500"
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-neutral-200 p-4">
          {userEmail && (
            <p className="mb-2.5 truncate px-1 text-xs text-neutral-600" title={userEmail}>
              {userEmail}
            </p>
          )}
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

      {/* Mobile Top Bar (64px height, 44px Apple HIG tap targets) */}
      <header className="sticky top-0 z-40 border-b border-white/85 bg-white/75 pt-[env(safe-area-inset-top)] shadow-[0_2px_16px_rgba(6,50,59,0.04)] backdrop-blur-xl md:hidden print:hidden">
        <div className="flex h-16 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2">
            {mobileMeta.backHref ? (
              <button
                type="button"
                onClick={() => {
                  if (window.history.length > 1) {
                    router.back();
                  } else {
                    router.push(mobileMeta.backHref!);
                  }
                }}
                aria-label="Go back"
                className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#06323B] active:bg-neutral-900/5"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : (
              <Link href="/" prefetch className="flex items-center shrink-0">
                <BrandLogo />
              </Link>
            )}

            {mobileMeta.backHref && (
              <span className="truncate text-[17px] font-semibold leading-6 text-[#0A1417]">
                {mobileMeta.title}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!mobileMeta.isFormRoute && (
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label="Refresh"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/90 bg-white/80 text-[#06323B] shadow-[0_2px_10px_rgba(6,50,59,0.06)] backdrop-blur-md transition active:scale-95 active:bg-white disabled:opacity-60"
              >
                <RefreshCw
                  className={cn("h-4.5 w-4.5", refreshing && "animate-spin")}
                />
              </button>
            )}

            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((curr) => !curr)}
                aria-label="Account"
                aria-expanded={accountOpen}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/90 bg-white/80 text-[#06323B] shadow-[0_2px_10px_rgba(6,50,59,0.06)] backdrop-blur-md transition active:scale-95 active:bg-white"
              >
                <UserCircle2 className="h-5 w-5" />
              </button>

              {accountOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-56 rounded-2xl border border-white/85 bg-white/92 p-3 shadow-[0_12px_36px_rgba(15,23,42,0.14)] ring-1 ring-neutral-900/5 backdrop-blur-xl">
                  {userEmail && (
                    <p className="mb-2.5 truncate text-xs font-medium text-neutral-800">
                      {userEmail}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-950 active:bg-neutral-100 disabled:opacity-60"
                  >
                    {signingOut ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LogOut className="h-4 w-4" />
                    )}
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="md:pl-60 print:pl-0">
        <PullToRefresh
          disabled={mobileMeta.isFormRoute}
          refreshing={refreshing}
          onRefresh={handleRefresh}
        >
          <main className="mx-auto w-full max-w-6xl px-4 py-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:px-6 md:py-8 md:pb-10 lg:px-8 print:max-w-none print:p-0">
            {children}
          </main>
        </PullToRefresh>
      </div>

      {/* Floating Frosted 5-Tab Bottom Dock */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-5 items-center rounded-3xl border border-white/90 bg-white/85 px-2 py-1.5 shadow-[0_14px_38px_rgba(6,50,59,0.16)] backdrop-blur-2xl md:hidden print:hidden"
      >
        <MobileTabLink
          href="/"
          label="Home"
          icon={Home}
          active={isActivePath(pathname, "/")}
        />
        <MobileTabLink
          href="/clients"
          label="Clients"
          icon={Building2}
          active={isActivePath(pathname, "/clients")}
        />
        <Link
          href="/hardware/new"
          prefetch
          aria-label="Add hardware"
          className="-mt-4 flex min-h-12 flex-col items-center justify-center gap-0.5 text-xs font-semibold leading-4 text-[#06323B] transition active:scale-95"
        >
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-[#06323B] to-[#0B5563] text-white shadow-[0_8px_20px_rgba(6,50,59,0.28)] ring-4 ring-white/85">
            <Plus className="h-6 w-6" />
          </span>
          <span className="leading-4">Add</span>
        </Link>
        <MobileTabLink
          href="/hardware"
          label="Hardware"
          icon={HardDrive}
          active={
            pathname === "/hardware" ||
            (pathname.startsWith("/hardware/") && pathname !== "/hardware/new")
          }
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
      prefetch
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-xs leading-4 transition active:scale-95",
        active
          ? "bg-[#0B5563]/10 font-semibold text-[#06323B]"
          : "font-medium text-[#526368] hover:text-[#0A1417]"
      )}
    >
      <Icon
        className={cn(
          "h-5 w-5",
          active ? "text-[#06323B]" : "text-[#526368]"
        )}
      />
      <span className="leading-4">{label}</span>
    </Link>
  );
}
