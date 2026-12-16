import { cn } from "@/lib/utils";

const TONES = {
  success: "bg-success/10 text-success ring-success/20",
  warning: "bg-warning/10 text-warning ring-warning/25",
  danger: "bg-danger/10 text-danger ring-danger/20",
  info: "bg-primary/10 text-primary ring-primary/20",
  muted: "bg-secondary text-muted-foreground ring-border",
  lime: "bg-accent/35 text-accent-foreground ring-accent/60",
};

const MAP = {
  active: "success",
  present: "success",
  approved: "success",
  completed: "success",
  hired: "success",
  paid: "success",
  open: "success",
  valid: "success",
  selected: "success",
  offered: "success",
  acknowledged: "success",
  done: "success",
  pending: "warning",
  late: "warning",
  draft: "muted",
  probation: "warning",
  "on hold": "warning",
  "at risk": "warning",
  expiring: "warning",
  "half day": "warning",
  "on track": "info",
  screening: "info",
  shortlisted: "info",
  interview: "info",
  "on leave": "info",
  remote: "info",
  processing: "info",
  submitted: "info",
  analyzed: "success",
  uploaded: "muted",
  inactive: "muted",
  closed: "muted",
  cancelled: "muted",
  "not started": "muted",
  absent: "danger",
  rejected: "danger",
  terminated: "danger",
  expired: "danger",
  failed: "danger",
  overdue: "danger",
  "no show": "danger",
  "no hire": "danger",
  "not analyzed": "muted",
};

export function toneFor(status) {
  return TONES[MAP[String(status || "").toLowerCase()]] || TONES.muted;
}

export default function StatusPill({ status, className, dot = true }) {
  if (!status) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap",
        toneFor(status),
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
      {status}
    </span>
  );
}