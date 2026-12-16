import { Link } from "@tanstack/react-router";
import { Briefcase, CalendarDays, ClipboardList, UserCheck, UserMinus, UserPlus, Users } from "lucide-react";

const TILES = [
  { key: "total", label: "Total employees", icon: Users, hint: "All records", to: "/employees" },
  { key: "active", label: "Active", icon: UserCheck, hint: "Currently employed", to: "/employees" },
  { key: "inactive", label: "Inactive", icon: UserMinus, hint: "Exited / suspended", to: "/employees" },
  { key: "onLeave", label: "On leave", icon: CalendarDays, hint: "Today", to: "/leave" },
  { key: "openPositions", label: "Open positions", icon: Briefcase, hint: "Live requisitions", to: "/job-openings" },
  { key: "pendingLeave", label: "Pending approvals", icon: ClipboardList, hint: "Leave requests", to: "/leave" },
  { key: "newJoiners", label: "New joiners", icon: UserPlus, hint: "Last 30 days", to: "/employees" },
];

export default function MetricStrip({ metrics }) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-4 xl:grid-cols-7">
      {TILES.map((tile) => {
        const Icon = tile.icon;
        const value = metrics?.[tile.key] ?? 0;
        return (
          <Link
            key={tile.key}
            to={tile.to}
            className="group border-b border-r border-border p-4 transition-colors last:border-r-0 hover:bg-secondary/60 xl:border-b-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                {tile.label}
              </span>
              <Icon className="h-3.5 w-3.5 text-muted-foreground/70 transition-colors group-hover:text-primary" strokeWidth={1.9} />
            </div>
            <p className="num mt-2 text-[26px] font-semibold leading-none text-graphite">
              {value}
            </p>
            <p className="mt-1.5 text-[10.5px] text-muted-foreground">{tile.hint}</p>
          </Link>
        );
      })}
    </div>
  );
}