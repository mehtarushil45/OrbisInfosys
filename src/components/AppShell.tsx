"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  HardDrive,
  Home,
  Plus,
  Settings,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { PullToRefresh } from "./PullToRefresh";
import { usePortal } from "@/lib/portal-store";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: Home },
  { href: "/clients", label: "Clients", shortLabel: "Clients", icon: Building2 },
  { href: "/hardware", label: "Hardware", shortLabel: "Hardware", icon: HardDrive },
  { href: "/calendar", label: "Calendar", shortLabel: "Calendar", icon: CalendarDays },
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
  if (pathname === "/calendar") {
    return { title: "Calendar", backHref: null, isFormRoute: false };
  }
  if (pathname === "/settings") {
    return { title: "Settings", backHref: null, isFormRoute: false };
  }
  return { title: "Orbis Infosys", backHref: "/", isFormRoute: false };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { refreshing, refresh } = usePortal();

  const mobileMeta = getMobileHeaderMeta(pathname);

  const handleRefresh = useCallback(async () => {
    if (mobileMeta.isFormRoute) return;
    await refresh({ force: true });
  }, [mobileMeta.isFormRoute, refresh]);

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
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-5 items-center gap-0.5 rounded-3xl border border-white/90 bg-white/85 px-1.5 py-1.5 shadow-[0_14px_38px_rgba(6,50,59,0.16)] backdrop-blur-2xl md:hidden print:hidden"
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
        <MobileTabLink
          href="/hardware"
          label="Hardware"
          icon={HardDrive}
          active={isActivePath(pathname, "/hardware")}
        />
        <MobileTabLink
          href="/calendar"
          label="Calendar"
          icon={CalendarDays}
          active={isActivePath(pathname, "/calendar")}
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
        "flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-1.5 text-[11px] leading-4 transition active:scale-95 sm:text-xs",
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
