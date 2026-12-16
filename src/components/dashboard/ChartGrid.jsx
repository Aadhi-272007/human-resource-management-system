import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Briefcase, PieChart as PieIcon, TrendingUp } from "lucide-react";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import { AXIS_PROPS, CHART_COLORS, TOOLTIP_STYLE } from "@/lib/chartTheme";

const hasValues = (rows) => Array.isArray(rows) && rows.some((r) => Number(r.value || r.count || 0) > 0);

export default function ChartGrid({ data }) {
  const growth = data?.growth || [];
  const departments = data?.departments || [];
  const attendance = data?.attendance || [];
  const pipeline = data?.pipeline || [];
  const maxStage = Math.max(1, ...pipeline.map((p) => Number(p.count) || 0));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SectionCard
        title="Workforce growth"
        description="Headcount by month"
        icon={TrendingUp}
        bodyClassName="p-3 pt-4"
      >
        {hasValues(growth) ? (
          <ResponsiveContainer width="100%" height={210}>
            <AreaChart data={growth} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#245B4A" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#245B4A" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#DDE4DC" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" {...AXIS_PROPS} />
              <YAxis allowDecimals={false} {...AXIS_PROPS} />
              <Tooltip {...TOOLTIP_STYLE} />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#245B4A"
                strokeWidth={2}
                fill="url(#growthFill)"
                name="Headcount"
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <EmptyState
            compact
            icon={TrendingUp}
            title="No headcount history yet"
            description="Add employees with joining dates to see workforce growth over time."
          />
        )}
      </SectionCard>

      <SectionCard
        title="Department distribution"
        description="Active headcount split"
        icon={PieIcon}
        bodyClassName="p-3 pt-4"
      >
        {hasValues(departments) ? (
          <div className="flex flex-col items-center gap-2 sm:flex-row">
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Pie
                  data={departments}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={46}
                  outerRadius={72}
                  paddingAngle={2}
                  strokeWidth={0}
                >
                  {departments.map((entry, i) => (
                    <Cell key={entry.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip {...TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="w-full space-y-1.5 sm:w-[46%]">
              {departments.slice(0, 6).map((dept, i) => (
                <li key={dept.name} className="flex items-center gap-2 text-[11.5px]">
                  <span
                    className="h-2 w-2 shrink-0 rounded-sm"
                    style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                  />
                  <span className="truncate text-foreground/80">{dept.name}</span>
                  <span className="num ml-auto text-muted-foreground">{dept.value}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <EmptyState
            compact
            icon={PieIcon}
            title="No department data"
            description="Create departments and assign employees to see the distribution."
          />
        )}
      </SectionCard>

      <SectionCard
        title="Attendance overview"
        description="Last 7 recorded days"
        icon={BarChart3}
        bodyClassName="p-3 pt-4"
      >
        {hasValues(attendance) ? (
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={attendance} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#DDE4DC" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" {...AXIS_PROPS} />
              <YAxis allowDecimals={false} {...AXIS_PROPS} />
              <Tooltip {...TOOLTIP_STYLE} />
              <Bar dataKey="value" fill="#245B4A" radius={[4, 4, 0, 0]} name="Present" maxBarSize={34} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <EmptyState
            compact
            icon={BarChart3}
            title="No attendance recorded"
            description="Check-ins appear here once your team starts marking attendance."
          />
        )}
      </SectionCard>

      <SectionCard
        title="Recruitment pipeline"
        description="Applications by stage"
        icon={Briefcase}
        bodyClassName="p-4 pt-3"
      >
        {hasValues(pipeline) ? (
          <ul className="space-y-2.5">
            {pipeline.map((stage) => (
              <li key={stage.label}>
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-foreground/80">{stage.label}</span>
                  <span className="num font-medium text-muted-foreground">{stage.count}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.round((Number(stage.count) / maxStage) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            compact
            icon={Briefcase}
            title="No applications yet"
            description="Create a job opening and add candidates to start the pipeline."
          />
        )}
      </SectionCard>
    </div>
  );
}