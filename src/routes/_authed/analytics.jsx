import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Download, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import { AXIS_PROPS, CHART_COLORS, TOOLTIP_STYLE } from "@/lib/chartTheme";
import { asList, downloadCsv, money } from "@/lib/format";

export const Route = createFileRoute("/_authed/analytics")({
  ssr: false,
  head: () => ({ meta: [{ title: "Workforce Analytics · AASU" }] }),
  component: AnalyticsPage,
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const YEAR = new Date().getFullYear();

function AnalyticsPage() {
  const [state, setState] = useState({
    employees: [],
    departments: [],
    attendance: [],
    leaveRequests: [],
    payslips: [],
    applications: [],
    reviews: [],
    loading: true,
  });
  const [department, setDepartment] = useState("all");
  const [year, setYear] = useState(String(YEAR));

  const load = useCallback(async () => {
    const [employees, departments, attendance, leaveRequests, payslips, applications, reviews] = await Promise.all([
      db.entities.Employee.list("-created_date", 500),
      db.entities.Department.list("-created_date", 200),
      db.entities.Attendance.list("-date", 500),
      db.entities.LeaveRequest.list("-created_date", 300),
      db.entities.Payslip.list("-created_date", 500),
      db.entities.Application.list("-created_date", 500),
      db.entities.PerformanceReview.list("-created_date", 300),
    ]);
    setState({
      employees: asList(employees),
      departments: asList(departments),
      attendance: asList(attendance),
      leaveRequests: asList(leaveRequests),
      payslips: asList(payslips),
      applications: asList(applications),
      reviews: asList(reviews),
      loading: false,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const employees = state.employees.filter(
    (employee) => department === "all" || employee.department === department,
  );

  const joiningTrend = useMemo(() => {
    const rows = MONTHS.map((label) => ({ label, value: 0 }));
    employees.forEach((employee) => {
      if (!employee.joining_date || !String(employee.joining_date).startsWith(year)) return;
      const month = Number(String(employee.joining_date).slice(5, 7)) - 1;
      if (month >= 0 && month < 12) rows[month].value += 1;
    });
    return rows;
  }, [employees, year]);

  const headcountByDepartment = useMemo(
    () =>
      state.departments
        .map((dept) => ({
          label: dept.name,
          value: employees.filter((e) => e.department === dept.id && e.employment_status === "Active").length,
        }))
        .filter((row) => row.value > 0),
    [state.departments, employees],
  );

  const attendanceMix = useMemo(() => {
    const counts = {};
    state.attendance
      .filter((row) => String(row.date || "").startsWith(year))
      .forEach((row) => {
        counts[row.status || "Present"] = (counts[row.status || "Present"] || 0) + 1;
      });
    return Object.entries(counts).map(([label, value]) => ({ label, value }));
  }, [state.attendance, year]);

  const leaveByType = useMemo(() => {
    const counts = {};
    state.leaveRequests
      .filter((row) => row.status === "Approved" && String(row.start_date || "").startsWith(year))
      .forEach((row) => {
        counts[row.leave_type_name || "Unspecified"] = (counts[row.leave_type_name || "Unspecified"] || 0) + (Number(row.days) || 0);
      });
    return Object.entries(counts).map(([label, value]) => ({ label, value }));
  }, [state.leaveRequests, year]);

  const payrollByMonth = useMemo(() => {
    const rows = MONTHS.map((label) => ({ label, value: 0 }));
    state.payslips
      .filter((row) => String(row.period_year) === year)
      .forEach((row) => {
        const month = Number(row.period_month) - 1;
        if (month >= 0 && month < 12) rows[month].value += Number(row.net_pay) || 0;
      });
    return rows;
  }, [state.payslips, year]);

  const funnel = useMemo(() => {
    const stages = ["Applied", "Resume Analysis", "Screening", "Shortlisted", "Interview", "Selected", "Offered", "Hired"];
    return stages.map((stage) => ({
      label: stage,
      value: state.applications.filter((app) => app.stage === stage).length,
    }));
  }, [state.applications]);

  const avgRating = useMemo(() => {
    const rated = state.reviews.filter((review) => Number(review.overall_rating) > 0);
    if (!rated.length) return null;
    return (rated.reduce((sum, review) => sum + Number(review.overall_rating), 0) / rated.length).toFixed(2);
  }, [state.reviews]);

  const hasValues = (rows) => rows.some((row) => Number(row.value) > 0);

  const exportReport = () => {
    downloadCsv(`aasu-analytics-${year}.csv`, [
      ["AASU — Workforce analytics", year],
      [],
      ["Headcount by department", "Active employees"],
      ...headcountByDepartment.map((row) => [row.label, row.value]),
      [],
      ["Joining trend", "New joiners"],
      ...joiningTrend.map((row) => [row.label, row.value]),
      [],
      ["Attendance", "Records"],
      ...attendanceMix.map((row) => [row.label, row.value]),
      [],
      ["Approved leave days by type", "Days"],
      ...leaveByType.map((row) => [row.label, row.value]),
      [],
      ["Net payroll", "Amount"],
      ...payrollByMonth.map((row) => [row.label, row.value]),
      [],
      ["Recruitment pipeline", "Applications"],
      ...funnel.map((row) => [row.label, row.value]),
      [],
      ["Average performance rating", avgRating ?? "No data"],
    ]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="More"
        title="Workforce Analytics"
        description="Reports built only from records in this workspace. Empty periods show an empty state, never a fabricated chart."
        meta={<span>{year} · {employees.length} employees in scope</span>}
        actions={
          <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={exportReport}>
            <Download className="h-3.5 w-3.5" /> Export report
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={department} onValueChange={setDepartment}>
          <SelectTrigger className="h-9 w-[190px] bg-card text-[12.5px]"><SelectValue placeholder="All departments" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {state.departments.map((dept) => (
              <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={year} onValueChange={setYear}>
          <SelectTrigger className="h-9 w-[120px] bg-card text-[12.5px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[YEAR - 1, YEAR, YEAR + 1].map((y) => (
              <SelectItem key={y} value={String(y)}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-4">
        {[
          { label: "Active employees", value: employees.filter((e) => e.employment_status === "Active").length },
          { label: "Departments", value: headcountByDepartment.length },
          { label: "Applications", value: state.applications.length },
          { label: "Avg. performance", value: avgRating ?? "—" },
        ].map((stat) => (
          <div key={stat.label} className="border-b border-r border-border p-4 last:border-r-0 sm:border-b-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
            <p className="num mt-2 text-[22px] font-semibold leading-none">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Joining trend" description={`New joiners by month · ${year}`} icon={TrendingUp} bodyClassName="p-3 pt-4">
          {hasValues(joiningTrend) ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={joiningTrend} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#DDE4DC" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...AXIS_PROPS} />
                <YAxis allowDecimals={false} {...AXIS_PROPS} />
                <Tooltip {...TOOLTIP_STYLE} />
                <Bar dataKey="value" fill="#245B4A" radius={[4, 4, 0, 0]} maxBarSize={30} name="Joiners" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState compact icon={TrendingUp} title="No joiners recorded" description="Employees with a joining date in this year appear here." />
          )}
        </SectionCard>

        <SectionCard title="Headcount by department" description="Active employees" icon={BarChart3} bodyClassName="p-3 pt-4">
          {headcountByDepartment.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={headcountByDepartment} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#DDE4DC" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...AXIS_PROPS} />
                <YAxis allowDecimals={false} {...AXIS_PROPS} />
                <Tooltip {...TOOLTIP_STYLE} />
                <Bar dataKey="value" fill="#C5E86C" radius={[4, 4, 0, 0]} maxBarSize={30} name="Employees" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState compact icon={BarChart3} title="No department headcount" description="Assign employees to departments to see this chart." />
          )}
        </SectionCard>

        <SectionCard title="Attendance mix" description={`Recorded days · ${year}`} bodyClassName="p-3 pt-4">
          {attendanceMix.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={attendanceMix} dataKey="value" nameKey="label" innerRadius={48} outerRadius={78} paddingAngle={2} strokeWidth={0}>
                  {attendanceMix.map((entry, index) => (
                    <Cell key={entry.label} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip {...TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState compact icon={BarChart3} title="No attendance data" description="Mark attendance to build this report." />
          )}
        </SectionCard>

        <SectionCard title="Approved leave by type" description={`Days · ${year}`} bodyClassName="p-3 pt-4">
          {leaveByType.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={leaveByType} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#DDE4DC" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...AXIS_PROPS} />
                <YAxis allowDecimals={false} {...AXIS_PROPS} />
                <Tooltip {...TOOLTIP_STYLE} />
                <Bar dataKey="value" fill="#2F7950" radius={[4, 4, 0, 0]} maxBarSize={30} name="Days" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState compact icon={BarChart3} title="No approved leave" description="Approved leave requests appear here by type." />
          )}
        </SectionCard>

        <SectionCard title="Net payroll trend" description={`Monthly net payable · ${year}`} bodyClassName="p-3 pt-4">
          {hasValues(payrollByMonth) ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={payrollByMonth} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="#DDE4DC" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...AXIS_PROPS} />
                <YAxis {...AXIS_PROPS} width={70} tickFormatter={(value) => `₹${Math.round(value / 1000)}k`} />
                <Tooltip {...TOOLTIP_STYLE} formatter={(value) => money(value)} />
                <Line type="monotone" dataKey="value" stroke="#245B4A" strokeWidth={2} dot={{ r: 3 }} name="Net payroll" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState compact icon={BarChart3} title="No payroll data" description="Process payroll to see monthly net payable." />
          )}
        </SectionCard>

        <SectionCard title="Recruitment funnel" description="All applications by stage" bodyClassName="p-4 pt-3">
          {hasValues(funnel) ? (
            <ul className="space-y-2.5">
              {funnel.map((stage) => {
                const max = Math.max(...funnel.map((row) => row.value), 1);
                return (
                  <li key={stage.label}>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-foreground/80">{stage.label}</span>
                      <span className="num text-muted-foreground">{stage.value}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((stage.value / max) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState compact icon={BarChart3} title="No applications yet" description="Recruitment activity appears here once candidates apply." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}