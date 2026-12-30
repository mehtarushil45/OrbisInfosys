import { cn } from "@/lib/utils";

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className }: BrandLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none shrink-0", className)}>
      <span
        aria-hidden="true"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DC2626] text-white"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4">
          <circle cx="12" cy="12" r="7.5" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <div className="min-w-0 leading-none">
        <span className="block text-[15px] font-extrabold tracking-tight text-[#DC2626] whitespace-nowrap">
          ORBIS INFOSYS
        </span>
        {!compact && (
          <span className="mt-1 block text-[11px] font-medium text-neutral-500 whitespace-nowrap">
            Internal Hardware Tracker
          </span>
        )}
      </div>
    </div>
  );
}
