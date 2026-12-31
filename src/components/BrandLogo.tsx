import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function BrandLogo({ className, size = "md" }: BrandLogoProps) {
  const heightClass =
    size === "lg" ? "h-12 sm:h-14" : size === "sm" ? "h-7" : "h-9";

  return (
    <span className={cn("inline-flex items-center select-none shrink-0", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/orbis-logo.png"
        alt="Orbis Infosys"
        width={433}
        height={133}
        className={cn(heightClass, "w-auto max-w-full object-contain")}
      />
    </span>
  );
}
