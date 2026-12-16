import { cn } from "@/lib/utils";

export default function SectionCard({
  title,
  description,
  action,
  icon: Icon,
  children,
  className,
  bodyClassName,
}) {
  return (
    <section className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />}
            <div className="min-w-0">
              <h2 className="truncate font-heading text-[13px] font-semibold text-graphite">{title}</h2>
              {description && (
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{description}</p>
              )}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}