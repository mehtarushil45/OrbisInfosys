"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowDown, Loader2 } from "lucide-react";

const PULL_THRESHOLD = 68;
const MAX_PULL = 104;
const STALE_RETURN_MS = 60_000;

interface PullToRefreshProps {
  disabled?: boolean;
  onRefreshStateChange?: (refreshing: boolean) => void;
  children: React.ReactNode;
}

export function PullToRefresh({
  disabled = false,
  onRefreshStateChange,
  children,
}: PullToRefreshProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pullDistance, setPullDistance] = useState(0);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const lastHiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    onRefreshStateChange?.(isPending);
  }, [isPending, onRefreshStateChange]);

  const triggerRefresh = useCallback(() => {
    if (disabled) return;
    startTransition(() => {
      router.refresh();
    });
  }, [disabled, router]);

  // Quietly refresh when returning from camera/WhatsApp after > 60 seconds
  useEffect(() => {
    if (disabled) return;
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        lastHiddenAtRef.current = Date.now();
      } else if (
        document.visibilityState === "visible" &&
        lastHiddenAtRef.current &&
        Date.now() - lastHiddenAtRef.current > STALE_RETURN_MS
      ) {
        lastHiddenAtRef.current = null;
        triggerRefresh();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [disabled, triggerRefresh]);

  function isAtPageTop(): boolean {
    return window.scrollY <= 2;
  }

  function hasOpenModal(): boolean {
    return Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
  }

  function handleTouchStart(e: React.TouchEvent) {
    if (disabled || isPending || hasOpenModal()) return;
    if (!isAtPageTop() || e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    startXRef.current = e.touches[0].clientX;
    pullingRef.current = false;
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (disabled || isPending || startYRef.current === null || startXRef.current === null) {
      return;
    }
    if (!isAtPageTop() || hasOpenModal()) {
      startYRef.current = null;
      setPullDistance(0);
      return;
    }

    const deltaY = e.touches[0].clientY - startYRef.current;
    const deltaX = Math.abs(e.touches[0].clientX - startXRef.current);

    // Ignore horizontal swipes (e.g., carousels or back-swipe gestures)
    if (!pullingRef.current && deltaX > Math.abs(deltaY)) {
      startYRef.current = null;
      return;
    }

    if (deltaY > 10) {
      pullingRef.current = true;
      const damped = Math.min(MAX_PULL, (deltaY - 10) * 0.45);
      setPullDistance(damped);
    } else if (deltaY < 0) {
      pullingRef.current = false;
      setPullDistance(0);
    }
  }

  function handleTouchEnd() {
    if (pullingRef.current && pullDistance >= PULL_THRESHOLD) {
      triggerRefresh();
    }
    startYRef.current = null;
    startXRef.current = null;
    pullingRef.current = false;
    setPullDistance(0);
  }

  const indicatorHeight = isPending ? 44 : pullDistance;
  const readyToRelease = pullDistance >= PULL_THRESHOLD;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Pull-to-refresh visual bar (mobile only) */}
      <div
        aria-hidden="true"
        style={{
          height: `${indicatorHeight}px`,
          opacity: indicatorHeight > 8 ? Math.min(1, indicatorHeight / 42) : 0,
        }}
        className="pointer-events-none flex items-center justify-center overflow-hidden text-xs font-medium text-neutral-600 transition-[height,opacity] duration-150 ease-out md:hidden print:hidden"
      >
        {isPending ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1 text-neutral-900 shadow-xs">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Refreshing...
          </span>
        ) : indicatorHeight > 12 ? (
          <span className="inline-flex items-center gap-1.5">
            <ArrowDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                readyToRelease ? "rotate-180 text-neutral-950" : "text-neutral-500"
              }`}
            />
            {readyToRelease ? "Release to refresh" : "Pull to refresh"}
          </span>
        ) : null}
      </div>

      {children}
    </div>
  );
}
