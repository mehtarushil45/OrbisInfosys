import { getWarrantyState } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ShieldAlert, ShieldCheck, ShieldOff } from "lucide-react";

interface WarrantyBadgeProps {
  warrantyExpiry: string | null | undefined;
  showWhenNone?: boolean;
  className?: string;
}

export function WarrantyBadge({
  warrantyExpiry,
  showWhenNone = false,
  className,
}: WarrantyBadgeProps) {
  const state = getWarrantyState(warrantyExpiry);

  if (state.kind === "none") {
    if (!showWhenNone) return null;
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-xs font-medium text-neutral-500 whitespace-nowrap",
          className
        )}
      >
        {state.label}
      </span>
    );
  }

  if (state.kind === "expired") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800 whitespace-nowrap",
          className
        )}
      >
        <ShieldOff className="h-3.5 w-3.5 shrink-0" />
        {state.label}
      </span>
    );
  }

  if (state.kind === "expiring") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900 whitespace-nowrap",
          className
        )}
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        {state.label}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-xs font-medium text-neutral-800 whitespace-nowrap",
        className
      )}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
      {state.label}
    </span>
  );
}
