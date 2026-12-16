import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  FileText,
  FolderLock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ScrollText,
  Target,
  UserX,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import StatusPill from "@/components/aasu/StatusPill";
import EmptyState from "@/components/aasu/EmptyState";
import SectionCard from "@/components/aasu/SectionCard";
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import EmployeeForm from "@/components/employees/EmployeeForm";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, formatDate, formatMinutes, formatTime, initials, money, todayISO } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/employees/$employeeId")({
  ssr: false,
  head: () => ({ meta: [{ title: "Employee profile · AASU" }] }),
  component: EmployeeProfilePage,
});

function DetailRow({ label, value, mono }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2 last:border-b-0">
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</span>
      <span className={`text-right text-[12.5px] text-foreground ${mono ? "num" : ""}`}>{value || "—"}</span>
    </div>
  );
}

function EmployeeProfilePage() {
  const { employeeId } = Route.useParams();
  const options = useOrgOptions();
  const [state, setState] = useState({ employee: null, loading: true });
  const [formOpen, setFormOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    const employee = await db.entities.Employee.get(employeeId);
    const [attendance, leave, payslips, documents, goals, reviews, activity] = await Promise.all([
      db.entities.Attendance.filter({ employee: employeeId }, { sort: "-date", limit: 60 }),
      db.entities.LeaveRequest.filter({ employee: employeeId }, { sort: "-start_date", limit: 40 }),
      db.entities.Payslip.filter({ employee: employeeId }, { sort: "-created_date", limit: 24 }),
      db.entities.EmployeeDocument.filter({ employee: employeeId }, { sort: "-created_date", limit: 40 }),
      db.entities.EmployeeGoal.filter({ employee: employeeId }, { sort: "-created_date", limit: 40 }),
      db.entities.PerformanceReview.filter({ employee: employeeId }, { sort: "-created_date", limit: 20 }),
      db.entities.AuditLog.filter({ entity_id: employeeId }, { sort: "-created_date", limit: 20 }),
    ]);
    setState({
      employee,
      attendance: asList(attendance),
      leave: asList(leave),
      payslips: asList(payslips),
      documents: asList(documents),
      goals: asList(goals),
      reviews: asList(reviews),
      activity: asList(activity),
      loading: false,
    });
  }, [employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const employee = state.employee;
  const deptName = options.departments.find((d) => d.id === employee?.department)?.name;
  const desigName = options.designations.find((d) => d.id === employee?.designation)?.title;
  const manager = options.employees.find((e) => e.id === employee?.reporting_manager);
  const locationName = options.locations.find((l) => l.id === employee?.location)?.name;
  const shiftName = options.shifts.find((s) => s.id === employee?.shift)?.name;

  const deactivate = async () => {
    await db.entities.Employee.update(employeeId, { employment_status: "Inactive", exit_date: todayISO() });
    await logAudit({
      action: "Employee deactivated",
      entity: "Employee",
      entity_id: employeeId,
      summary: `${employee.first_name} ${employee.last_name} deactivated from profile`,
    });
    setConfirmOpen(false);
    await Promise.all([load(), options.reload()]);
  };

  if (state.loading) {
    return <div className="py-20 text-center text-sm text-muted-foreground">Loading employee record…</div>;
  }
  if (!employee) {
    return <EmptyState title="Employee not found" description="This record may have been deleted." />;
  }

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="h-8 gap-1.5 text-[12px]">
          <Link to="/employees"><ArrowLeft className="h-3.5 w-3.5" /> Directory</Link>
        </Button>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
            {initials(`${employee.first_name} ${employee.last_name}`)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-[22px] font-bold leading-tight text-graphite">
                {employee.first_name} {employee.last_name}
              </h1>
              <StatusPill status={employee.employment_status} />
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {desigName || "Designation not set"} · {deptName || "Department not set"}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground">
              <span className="num">{employee.employee_code || "No code"}</span>
              <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" />{employee.email}</span>
              {employee.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{employee.phone}</span>}
              {locationName && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{locationName}</span>}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => setFormOpen(true)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-[12.5px] text-danger"
            onClick={() => setConfirmOpen(true)}
            disabled={employee.employment_status === "Inactive"}
          >
            <UserX className="h-3.5 w-3.5" /> Deactivate
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">
          {[
            ["overview", "Overview"],
            ["personal", "Personal Information"],
            ["employment", "Employment"],
            ["attendance", "Attendance"],
            ["leave", "Leave"],
            ["payroll", "Payroll"],
            ["documents", "Documents"],
            ["performance", "Performance"],
            ["activity", "Activity History"],
          ].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-8 rounded-md border border-border bg-card px-2.5 text-[11.5px] data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="mt-4 grid gap-4 lg:grid-cols-3">
          <SectionCard title="Employment snapshot" icon={Briefcase}>
            <DetailRow label="Department" value={deptName} />
            <DetailRow label="Designation" value={desigName} />
            <DetailRow label="Reporting manager" value={manager ? `${manager.first_name} ${manager.last_name}` : "—"} />
            <DetailRow label="Employment type" value={employee.employment_type} />
            <DetailRow label="Joining date" value={formatDate(employee.joining_date)} mono />
            <DetailRow label="Shift" value={shiftName} />
          </SectionCard>
          <SectionCard title="Skills" icon={Target}>
            {employee.skills?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {employee.skills.map((skill) => (
                  <span key={skill} className="rounded-md bg-secondary px-2 py-1 text-[11px] font-medium text-foreground/80">
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No skills recorded yet.</p>
            )}
          </SectionCard>
          <SectionCard title="Recent activity" icon={ScrollText} bodyClassName="p-0">
            {state.activity.length ? (
              <ul className="divide-y divide-border">
                {state.activity.slice(0, 6).map((log) => (
                  <li key={log.id} className="px-4 py-2">
                    <p className="text-[12px] font-medium">{log.action}</p>
                    <p className="text-[11px] text-muted-foreground">{formatDate(log.created_date)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4"><EmptyState compact icon={ScrollText} title="No activity recorded" description="Changes to this record appear here." /></div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="personal" className="mt-4 grid gap-4 lg:grid-cols-2">
          <SectionCard title="Personal details">
            <DetailRow label="Date of birth" value={formatDate(employee.date_of_birth)} mono />
            <DetailRow label="Gender" value={employee.gender} />
            <DetailRow label="Address" value={employee.address} />
            <DetailRow label="Email" value={employee.email} />
            <DetailRow label="Phone" value={employee.phone} mono />
          </SectionCard>
          <SectionCard title="Emergency contact">
            <DetailRow label="Name" value={employee.emergency_contact_name} />
            <DetailRow label="Relation" value={employee.emergency_contact_relation} />
            <DetailRow label="Phone" value={employee.emergency_contact_phone} mono />
          </SectionCard>
          <SectionCard title="Education" className="lg:col-span-2">
            {employee.education?.length ? (
              <ul className="divide-y divide-border">
                {employee.education.map((row, i) => (
                  <li key={i} className="py-2 text-[12.5px]">
                    <span className="font-medium">{row.degree || "Degree"}</span>
                    <span className="text-muted-foreground"> · {row.institution || "Institution"} {row.graduation_year ? `· ${row.graduation_year}` : ""}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">No education recorded.</p>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="employment" className="mt-4 grid gap-4 lg:grid-cols-2">
          <SectionCard title="Employment">
            <DetailRow label="Employee code" value={employee.employee_code} mono />
            <DetailRow label="Employment type" value={employee.employment_type} />
            <DetailRow label="Status" value={employee.employment_status} />
            <DetailRow label="Joining date" value={formatDate(employee.joining_date)} mono />
            <DetailRow label="Exit date" value={formatDate(employee.exit_date)} mono />
          </SectionCard>
          <SectionCard title="Work experience">
            {employee.work_experience?.length ? (
              <ul className="divide-y divide-border">
                {employee.work_experience.map((row, i) => (
                  <li key={i} className="py-2 text-[12.5px]">
                    <span className="font-medium">{row.title || "Role"}</span>
                    <span className="text-muted-foreground"> · {row.company || "Company"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">No prior experience recorded.</p>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="attendance" className="mt-4">
          <SectionCard title="Attendance history" icon={CalendarCheck} bodyClassName="p-0">
            {state.attendance.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Date", "Check-in", "Check-out", "Hours", "Late", "Status"].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.attendance.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="num text-[11.5px]">{formatDate(row.date)}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatTime(row.check_in)}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatTime(row.check_out)}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatMinutes(row.worked_minutes)}</TableCell>
                      <TableCell className="num text-[11.5px]">{row.late_minutes || 0}m</TableCell>
                      <TableCell><StatusPill status={row.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4"><EmptyState compact icon={CalendarCheck} title="No attendance yet" description="Attendance records for this employee will appear here." /></div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="leave" className="mt-4">
          <SectionCard title="Leave history" icon={CalendarDays} bodyClassName="p-0">
            {state.leave.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Type", "From", "To", "Days", "Status"].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.leave.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-[12px]">{row.leave_type_name}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatDate(row.start_date)}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatDate(row.end_date)}</TableCell>
                      <TableCell className="num text-[11.5px]">{row.days}</TableCell>
                      <TableCell><StatusPill status={row.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4"><EmptyState compact icon={CalendarDays} title="No leave records" description="Applied and approved leave appears here." /></div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="payroll" className="mt-4">
          <SectionCard title="Payslip history" icon={FileText} bodyClassName="p-0">
            {state.payslips.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Period", "Gross", "Deductions", "Net pay", "Status"].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.payslips.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="num text-[11.5px]">{String(row.period_month).padStart(2, "0")}/{row.period_year}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(row.gross)}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(row.total_deductions)}</TableCell>
                      <TableCell className="num text-[11.5px] font-semibold">{money(row.net_pay)}</TableCell>
                      <TableCell><StatusPill status={row.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4"><EmptyState compact icon={FileText} title="No payslips yet" description="Run payroll for this employee to generate payslips." /></div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <SectionCard title="Documents" icon={FolderLock} bodyClassName="p-0">
            {state.documents.length ? (
              <ul className="divide-y divide-border">
                {state.documents.map((doc) => (
                  <li key={doc.id} className="flex items-center justify-between px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium">{doc.title}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{doc.category_name || "Uncategorised"} · {doc.file_name}</p>
                    </div>
                    <span className="num text-[11px] text-muted-foreground">{formatDate(doc.expiry_date)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4"><EmptyState compact icon={FolderLock} title="No documents" description="Upload contracts, certificates and ID documents from the Documents module." /></div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="performance" className="mt-4 grid gap-4 lg:grid-cols-2">
          <SectionCard title="Goals" icon={Target} bodyClassName="p-0">
            {state.goals.length ? (
              <ul className="divide-y divide-border">
                {state.goals.map((goal) => (
                  <li key={goal.id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-[12.5px] font-medium">{goal.title}</p>
                      <StatusPill status={goal.status} />
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${goal.progress || 0}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4"><EmptyState compact icon={Target} title="No goals set" description="Create goals from the Employee Goals module." /></div>
            )}
          </SectionCard>
          <SectionCard title="Reviews" icon={ClipboardCheck} bodyClassName="p-0">
            {state.reviews.length ? (
              <ul className="divide-y divide-border">
                {state.reviews.map((review) => (
                  <li key={review.id} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <p className="text-[12.5px] font-medium">{review.review_type}</p>
                      <p className="text-[11px] text-muted-foreground">{review.cycle_name || "No cycle"}</p>
                    </div>
                    <span className="num text-[12px] font-semibold">{review.overall_rating ?? "—"}/5</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4"><EmptyState compact icon={ClipboardCheck} title="No reviews" description="Performance reviews appear here once submitted." /></div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="activity" className="mt-4">
          <SectionCard title="Activity history" icon={ScrollText} bodyClassName="p-0">
            {state.activity.length ? (
              <ul className="divide-y divide-border">
                {state.activity.map((log) => (
                  <li key={log.id} className="px-4 py-2.5">
                    <p className="text-[12.5px] font-medium">{log.action}</p>
                    <p className="text-[11px] text-muted-foreground">{log.summary}</p>
                    <p className="num mt-0.5 text-[10px] text-muted-foreground/80">{formatDate(log.created_date)} · {log.actor_name || log.actor_email}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4"><EmptyState compact icon={ScrollText} title="No activity yet" description="Employee changes are recorded in the audit trail." /></div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      <EmployeeForm
        open={formOpen}
        onOpenChange={setFormOpen}
        employee={employee}
        options={options}
        existing={options.employees}
        onSaved={async () => {
          await Promise.all([load(), options.reload()]);
        }}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Deactivate employee"
        description={`${employee.first_name} ${employee.last_name} will be marked inactive with today's exit date.`}
        confirmLabel="Deactivate"
        onConfirm={deactivate}
      />
    </div>
  );
}