import { cn } from "@/lib/utils";

export default function EmptyState({ icon: Icon, title, description, action, compact = false, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 text-center",
        compact ? "px-4 py-6" : "px-6 py-12",
        className,
      )}
    >
      {Icon && (
        <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-card text-primary shadow-sm ring-1 ring-border">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
        </span>
      )}
      <p className="font-heading text-sm font-semibold text-graphite">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}