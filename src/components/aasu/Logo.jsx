import { cn } from "@/lib/utils";

export function BrandMark({ className, size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 34 34"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="34" height="34" rx="10" fill="hsl(var(--forest))" />
      <path
        d="M9.6 24.6 17 8.6l7.4 16"
        fill="none"
        stroke="hsl(var(--lime))"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M13.2 20.2h7.6" stroke="hsl(var(--lime))" strokeWidth="2.3" strokeLinecap="round" />
      <rect x="15.4" y="25" width="3.2" height="1.6" rx="0.8" fill="hsl(var(--lime))" opacity="0.55" />
    </svg>
  );
}

export default function Logo({ compact = false, className, markSize = 34 }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark size={markSize} />
      {!compact && (
        <div className="min-w-0 leading-none">
          <div className="font-heading text-[15px] font-extrabold tracking-[0.16em] text-graphite">
            AASU
          </div>
          <div className="mt-1 text-[9px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
            HRMS
          </div>
        </div>
      )}
    </div>
  );
}