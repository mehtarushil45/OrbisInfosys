"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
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
    return { title: "Print Summary", backHref: id ? `/clients/${id}` : "/clients", isFormRoute: false };
  }
  if (pathname.startsWith("/clients/")) {
    return { title: "Client Details", backHref: "/clients", isFormRoute: false };
  }
  if (pathname === "/hardware") {
    return { title: "All Hardware", backHref: null, isFormRoute: false };
  }
  if (pathname === "/hardware/new") {
    return { title: "Scan / Add Hardware", backHref: "/hardware", isFormRoute: true };
  }
  if (pathname.startsWith("/hardware/") && pathname.endsWith("/edit")) {
    const id = pathname.split("/")[2];
    return { title: "Edit Hardware", backHref: id ? `/hardware/${id}` : "/hardware", isFormRoute: true };
  }
  if (pathname.startsWith("/hardware/")) {
    return { title: "Hardware Details", backHref: "/hardware", isFormRoute: false };
  }
  if (pathname === "/settings") {
    return { title: "Settings", backHref: null, isFormRoute: false };
  }
  return { title: "Orbis Infosys", backHref: "/", isFormRoute: false };
}

function PendingTopBar() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-[70] h-0.5 overflow-hidden bg-neutral-200"
    >
      <span className="block h-full w-1/2 animate-[pulse_0.7s_ease-in-out_infinite] bg-neutral-950" />
    </span>
  );
}

export function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();

  const [signingOut, setSigningOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [headerRefreshing, startHeaderRefresh] = useTransition();
  const accountRef = useRef<HTMLDivElement>(null);

  const mobileMeta = getMobileHeaderMeta(pathname);
  const isRefreshing = pullRefreshing || headerRefreshing;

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

  const handleManualRefresh = useCallback(() => {
    if (mobileMeta.isFormRoute) return;
    startHeaderRefresh(() => {
      router.refresh();
    });
  }, [mobileMeta.isFormRoute, router]);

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
    <div className="min-h-dvh bg-[#FAFAFA] text-neutral-950">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-neutral-200 bg-white md:flex print:hidden">
        <div className="flex h-16 items-center border-b border-neutral-200 px-5">
          <Link
            href="/"
            className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
          >
            <BrandLogo />
          </Link>
        </div>

        <div className="px-4 pt-5 pb-3">
          <Link
            href="/hardware/new"
            className="relative flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 active:scale-[0.99]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Scan / Add Hardware
            <PendingTopBar />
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
                <span className="flex-1">{item.label}</span>
                <PendingDot />
                <PendingTopBar />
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

      {/* Mobile Contextual Top Bar (with safe-area-inset-top) */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white pt-[env(safe-area-inset-top)] md:hidden print:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-2">
          <div className="flex min-w-0 items-center gap-1.5">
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
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-neutral-900 active:bg-neutral-100"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : (
              <Link href="/" className="flex items-center pl-2 pr-1">
                <BrandLogo compact />
              </Link>
            )}

            {mobileMeta.backHref ? (
              <span className="truncate text-base font-semibold text-neutral-950">
                {mobileMeta.title}
              </span>
            ) : pathname !== "/" ? (
              <span className="sr-only">{mobileMeta.title}</span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1 pr-1">
            {!mobileMeta.isFormRoute && (
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                aria-label="Refresh page"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-neutral-700 active:bg-neutral-100 disabled:opacity-60"
              >
                <RefreshCw
                  className={cn("h-4 w-4", isRefreshing && "animate-spin text-neutral-950")}
                />
              </button>
            )}

            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((curr) => !curr)}
                aria-label="Account menu"
                aria-expanded={accountOpen}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-neutral-700 active:bg-neutral-100"
              >
                <UserCircle2 className="h-5 w-5" />
              </button>

              {accountOpen && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-60 rounded-xl border border-neutral-200 bg-white p-3 shadow-lg">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
                    Signed in
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-neutral-950">
                    {userEmail}
                  </p>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-950 active:bg-neutral-100 disabled:opacity-60"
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
      <div className="md:pl-64 print:pl-0">
        <PullToRefresh
          disabled={mobileMeta.isFormRoute}
          onRefreshStateChange={setPullRefreshing}
        >
          <main className="mx-auto w-full max-w-6xl px-4 py-4 pb-[calc(6.75rem+env(safe-area-inset-bottom))] sm:px-6 md:py-8 md:pb-10 lg:px-8 print:max-w-none print:p-0">
            {children}
          </main>
        </PullToRefresh>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-neutral-200 bg-white/98 pt-1 pb-[calc(0.35rem+env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden print:hidden"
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
          aria-label="Scan or add hardware"
          className="relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold text-neutral-950 active:bg-neutral-100"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-950 text-white shadow-xs">
            <Plus className="h-4 w-4" />
          </span>
          <span>Add</span>
          <PendingTopBar />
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

function PendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-neutral-500" />;
}

function MobileTabIcon({
  icon: Icon,
  active,
}: {
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  const { pending } = useLinkStatus();
  if (pending) {
    return <Loader2 className="h-[18px] w-[18px] animate-spin text-neutral-950" />;
  }
  return (
    <Icon
      className={cn(
        "h-[18px] w-[18px]",
        active ? "text-neutral-950" : "text-neutral-500"
      )}
    />
  );
}

function MobileTabLink({
  href,
  label,
  icon,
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
        "relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] transition active:bg-neutral-100",
        active ? "font-semibold text-neutral-950" : "font-medium text-neutral-500"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
          active ? "bg-neutral-100" : "bg-transparent"
        )}
      >
        <MobileTabIcon icon={icon} active={active} />
      </span>
      <span className="leading-none">{label}</span>
      <PendingTopBar />
    </Link>
  );
}
