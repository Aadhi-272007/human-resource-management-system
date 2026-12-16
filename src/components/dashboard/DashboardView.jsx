import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Download, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import MetricStrip from "@/components/dashboard/MetricStrip";
import ChartGrid from "@/components/dashboard/ChartGrid";
import PanelGrid from "@/components/dashboard/PanelGrid";
import { PERIOD_OPTIONS } from "@/lib/chartTheme";
import { downloadCsv } from "@/lib/format";

export default function DashboardView({ data, period, onPeriodChange, loading = false }) {
  const navigate = useNavigate();
  const [today, setToday] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    );
  }, []);

  const exportReport = () => {
    const m = data?.metrics || {};
    downloadCsv(`aasu-workforce-report-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["AASU — Workforce report"],
      ["Generated", new Date().toISOString()],
      ["Reporting period", PERIOD_OPTIONS.find((p) => p.value === period)?.label || ""],
      [],
      ["Metric", "Value"],
      ["Total employees", m.total ?? 0],
      ["Active employees", m.active ?? 0],
      ["Inactive employees", m.inactive ?? 0],
      ["On leave", m.onLeave ?? 0],
      ["Open positions", m.openPositions ?? 0],
      ["Pending leave approvals", m.pendingLeave ?? 0],
      ["New joiners (30 days)", m.newJoiners ?? 0],
    ]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-col gap-4 border-b border-border pb-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
            Overview · {today || "Workforce intelligence"}
          </p>
          <h1 className="font-heading text-[26px] font-bold leading-tight tracking-tight text-graphite sm:text-[30px]">
            Workforce Overview
          </h1>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
            A unified view of your organization's people, operations and workforce intelligence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={period} onValueChange={onPeriodChange}>
            <SelectTrigger className="h-9 w-[150px] bg-card text-[12.5px]">
              <SelectValue placeholder="Period" />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <form
            className="relative"
            onSubmit={(event) => {
              event.preventDefault();
              navigate({ to: "/employees", search: { q: query } });
            }}
          >
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search employees"
              className="h-9 w-[170px] bg-card pl-8 text-[12.5px]"
              aria-label="Search employees"
            />
          </form>

          <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={exportReport}>
            <Download className="h-3.5 w-3.5" />
            Export report
          </Button>

          <Button asChild size="sm" className="h-9 gap-1.5 text-[12.5px]">
            <Link to="/employees" search={{ new: "1" }}>
              <Plus className="h-3.5 w-3.5" />
              Add employee
            </Link>
          </Button>
        </div>
      </div>

      <MetricStrip metrics={data?.metrics} />

      <ChartGrid data={data} />

      <PanelGrid data={data} />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border bg-card/60 px-4 py-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Get started
        </span>
        <Button asChild variant="outline" size="sm" className="h-8 text-[12px]">
          <Link to="/departments" search={{ new: "1" }}>Create department</Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-8 text-[12px]">
          <Link to="/job-openings" search={{ new: "1" }}>Create first job opening</Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-8 text-[12px]">
          <Link to="/shifts" search={{ new: "1" }}>Configure shifts</Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-8 text-[12px]">
          <Link to="/salary-structures" search={{ new: "1" }}>Set up salary structures</Link>
        </Button>
        {loading && <span className="ml-auto text-[11px] text-muted-foreground">Refreshing…</span>}
      </div>
    </div>
  );
}