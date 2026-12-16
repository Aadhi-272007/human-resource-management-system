import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, CheckCircle2, Play, Plus, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, formatDate, money } from "@/lib/format";
import { computePayslip, sumField } from "@/lib/payroll";
import { monthLabel } from "@/lib/payslipPdf";
import { logAudit, pushNotification } from "@/lib/audit";

export const Route = createFileRoute("/_authed/payroll")({
  ssr: false,
  head: () => ({ meta: [{ title: "Payroll · AASU" }] }),
  component: PayrollPage,
});

const today = new Date();

function PayrollPage() {
  const options = useOrgOptions();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [runs, setRuns] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({ employee: "", structure: "", ctc: "", effective_from: "", notes: "" });

  const load = useCallback(async () => {
    const [runRows, assignmentRows] = await Promise.all([
      db.entities.PayrollRun.list("-created_date", 100),
      db.entities.EmployeeSalary.list("-created_date", 300),
    ]);
    setRuns(asList(runRows));
    setAssignments(asList(assignmentRows));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const monthDays = new Date(year, month, 0).getDate();

  const preview = useMemo(() => {
    const active = options.employees.filter((e) => e.employment_status === "Active");
    return active
      .map((employee) => {
        const assignment = assignments.find((a) => a.employee === employee.id && a.status !== "Inactive");
        const structureId = assignment?.structure || employee.salary_structure;
        const structure = options.salaryStructures.find((s) => s.id === structureId);
        if (!structure) return null;
        const computed = computePayslip({ structure, paidDays: monthDays, monthDays });
        return {
          employee,
          structure,
          ...computed,
          department: options.departments.find((d) => d.id === employee.department)?.name || "",
        };
      })
      .filter(Boolean);
  }, [options.employees, options.salaryStructures, options.departments, assignments, monthDays]);

  const totals = {
    gross: sumField(preview, "gross"),
    deductions: sumField(preview, "total_deductions"),
    net: sumField(preview, "net_pay"),
  };

  const existingRun = runs.find((run) => Number(run.period_month) === Number(month) && Number(run.period_year) === Number(year));

  const runPayroll = async () => {
    setError("");
    if (!preview.length) {
      setError("No active employee has a salary structure assigned. Assign structures before running payroll.");
      return;
    }
    if (existingRun) {
      setError(`Payroll for ${monthLabel(month, year)} already exists (${existingRun.status}).`);
      return;
    }
    setProcessing(true);
    try {
      const run = await db.entities.PayrollRun.create({
        label: monthLabel(month, year),
        period_month: Number(month),
        period_year: Number(year),
        status: "Draft",
        employee_count: preview.length,
        total_gross: totals.gross,
        total_deductions: totals.deductions,
        total_net: totals.net,
        processed_by: "HR admin",
      });

      await db.entities.Payslip.bulkCreate(
        preview.map((row) => ({
          payroll_run: run.id,
          employee: row.employee.id,
          employee_name: `${row.employee.first_name} ${row.employee.last_name}`,
          employee_code: row.employee.employee_code || "",
          department: row.department,
          period_month: Number(month),
          period_year: Number(year),
          basic: row.basic,
          hra: row.hra,
          allowances: row.allowances,
          bonus: row.bonus,
          gross: row.gross,
          pf: row.pf,
          professional_tax: row.professional_tax,
          income_tax: row.income_tax,
          other_deductions: 0,
          total_deductions: row.total_deductions,
          net_pay: row.net_pay,
          paid_days: row.paid_days,
          loss_of_pay_days: row.loss_of_pay_days,
          status: "Draft",
          generated_at: new Date().toISOString(),
        })),
      );

      await logAudit({
        action: "Payroll processed",
        entity: "PayrollRun",
        entity_id: run.id,
        summary: `${monthLabel(month, year)} payroll created for ${preview.length} employee(s)`,
      });
      await pushNotification({
        title: "Payroll draft created",
        message: `${monthLabel(month, year)} payroll is ready for review: ${preview.length} employees, net ${money(totals.net)}.`,
        type: "Payroll",
        link: "/payroll",
      });
      await load();
    } catch (err) {
      setError(err?.message || "Could not process payroll.");
    } finally {
      setProcessing(false);
    }
  };

  const updateRun = async (run, status) => {
    await db.entities.PayrollRun.update(run.id, {
      status,
      approved_at: status === "Approved" ? new Date().toISOString() : run.approved_at,
    });
    const payslips = asList(await db.entities.Payslip.filter({ payroll_run: run.id }, { limit: 500 }));
    if (payslips.length) {
      await db.entities.Payslip.bulkUpdate(payslips.map((payslip) => ({ id: payslip.id, status })));
    }
    await logAudit({
      action: `Payroll ${status.toLowerCase()}`,
      entity: "PayrollRun",
      entity_id: run.id,
      summary: `${run.label || monthLabel(run.period_month, run.period_year)} marked ${status.toLowerCase()}`,
    });
    await pushNotification({
      title: `Payroll ${status.toLowerCase()}`,
      message: `${run.label || monthLabel(run.period_month, run.period_year)} payroll was marked ${status.toLowerCase()}.`,
      type: "Payroll",
      severity: status === "Paid" ? "Info" : "Warning",
      link: "/payslips",
    });
    await load();
  };

  const saveAssignment = async () => {
    setError("");
    if (!assignForm.employee || !assignForm.structure) {
      setError("Select an employee and a salary structure.");
      return;
    }
    const employee = options.employees.find((e) => e.id === assignForm.employee);
    const structure = options.salaryStructures.find((s) => s.id === assignForm.structure);
    await db.entities.EmployeeSalary.create({
      employee: assignForm.employee,
      employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
      structure: assignForm.structure,
      structure_name: structure?.name || "",
      ctc: Number(assignForm.ctc) || 0,
      effective_from: assignForm.effective_from,
      notes: assignForm.notes,
      status: "Active",
    });
    await db.entities.Employee.update(assignForm.employee, { salary_structure: assignForm.structure });
    await logAudit({
      action: "Salary assigned",
      entity: "EmployeeSalary",
      summary: `${employee?.first_name} ${employee?.last_name} assigned ${structure?.name}`,
    });
    setAssignOpen(false);
    setAssignForm({ employee: "", structure: "", ctc: "", effective_from: "", notes: "" });
    await Promise.all([load(), options.reload()]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Finance"
        title="Payroll"
        description="Monthly payroll calculated with integer currency maths from each employee's assigned structure."
        meta={<span>{runs.length} payroll runs · {assignments.length} salary assignments</span>}
        actions={
          <Button size="sm" variant="outline" className="h-9 gap-1.5 text-[12.5px]" onClick={() => setAssignOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Assign salary
          </Button>
        }
      />

      <Tabs defaultValue="process">
        <TabsList className="flex h-auto justify-start gap-1 bg-transparent p-0">
          {[["process", "Process payroll"], ["runs", "Payroll history"], ["assignments", "Salary assignments"]].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-8 rounded-md border border-border bg-card px-3 text-[11.5px] data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="process" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Month</Label>
              <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                <SelectTrigger className="h-9 w-[150px] text-[12.5px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <SelectItem key={m} value={String(m)}>{monthLabel(m, year)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Year</Label>
              <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-9 w-[110px] text-[12.5px]" />
            </div>
            <div className="ml-auto flex items-center gap-2">
              {existingRun && <StatusPill status={existingRun.status} />}
              <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={runPayroll} disabled={processing || !!existingRun}>
                <Play className="h-3.5 w-3.5" /> {processing ? "Processing…" : "Run payroll"}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-4">
            {[
              { label: "Employees", value: preview.length, raw: true },
              { label: "Gross", value: money(totals.gross) },
              { label: "Deductions", value: money(totals.deductions) },
              { label: "Net payable", value: money(totals.net) },
            ].map((stat) => (
              <div key={stat.label} className="border-b border-r border-border p-4 last:border-r-0 sm:border-b-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
                <p className="num mt-2 text-[19px] font-semibold leading-none">{stat.value}</p>
              </div>
            ))}
          </div>

          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}

          <SectionCard title="Payroll preview" description={`${monthLabel(month, year)} · ${monthDays} days`} icon={Wallet} bodyClassName="p-0">
            {preview.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Employee", "Structure", "Basic", "Gross", "PF", "Tax", "Net pay"].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.map((row) => (
                    <TableRow key={row.employee.id}>
                      <TableCell>
                        <p className="text-[12.5px] font-medium">{row.employee.first_name} {row.employee.last_name}</p>
                        <p className="num text-[10.5px] text-muted-foreground">{row.employee.employee_code || ""}</p>
                      </TableCell>
                      <TableCell className="text-[11.5px]">{row.structure.name}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(row.basic)}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(row.gross)}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(row.pf)}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(row.income_tax + row.professional_tax)}</TableCell>
                      <TableCell className="num text-[11.5px] font-semibold">{money(row.net_pay)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4">
                <EmptyState
                  compact
                  icon={Wallet}
                  title="Nothing to preview"
                  description="Active employees need a salary structure assigned before payroll can be calculated."
                  action={<Button size="sm" className="gap-1.5" onClick={() => setAssignOpen(true)}><Plus className="h-3.5 w-3.5" /> Assign salary</Button>}
                />
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="runs" className="mt-4">
          <SectionCard title="Payroll history" description="Runs, totals and approval state" icon={BadgeCheck} bodyClassName="p-0">
            {runs.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Period", "Employees", "Gross", "Deductions", "Net", "Status", ""].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run) => (
                    <TableRow key={run.id}>
                      <TableCell className="text-[12.5px] font-medium">{run.label || monthLabel(run.period_month, run.period_year)}</TableCell>
                      <TableCell className="num text-[12px]">{run.employee_count || 0}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(run.total_gross)}</TableCell>
                      <TableCell className="num text-[11.5px]">{money(run.total_deductions)}</TableCell>
                      <TableCell className="num text-[11.5px] font-semibold">{money(run.total_net)}</TableCell>
                      <TableCell><StatusPill status={run.status} /></TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {run.status === "Draft" && (
                            <Button variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => updateRun(run, "Approved")}>
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </Button>
                          )}
                          {run.status === "Approved" && (
                            <Button variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => updateRun(run, "Paid")}>
                              Mark paid
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4">
                <EmptyState compact icon={BadgeCheck} title="No payroll runs yet" description="Process a month to create the first payroll run." />
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="assignments" className="mt-4">
          <SectionCard title="Salary assignments" description="Structure attached to each employee" icon={Wallet} bodyClassName="p-0">
            {assignments.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Employee", "Structure", "CTC", "Effective from", "Status"].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignments.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-[12.5px] font-medium">{row.employee_name}</TableCell>
                      <TableCell className="text-[12px]">{row.structure_name}</TableCell>
                      <TableCell className="num text-[11.5px]">{row.ctc ? money(row.ctc) : "—"}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatDate(row.effective_from)}</TableCell>
                      <TableCell><StatusPill status={row.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4">
                <EmptyState
                  compact
                  icon={Wallet}
                  title="No salary assignments"
                  description="Assign a salary structure to each employee so payroll can calculate their pay."
                  action={<Button size="sm" className="gap-1.5" onClick={() => setAssignOpen(true)}><Plus className="h-3.5 w-3.5" /> Assign salary</Button>}
                />
              </div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Assign salary</DialogTitle>
            <DialogDescription>The structure is attached to the employee record and used in every payroll run.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Employee</Label>
              <Select value={assignForm.employee || "none"} onValueChange={(v) => setAssignForm({ ...assignForm, employee: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select employee</SelectItem>
                  {options.employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Salary structure</Label>
              <Select value={assignForm.structure || "none"} onValueChange={(v) => setAssignForm({ ...assignForm, structure: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select structure" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select structure</SelectItem>
                  {options.salaryStructures.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Annual CTC</Label>
              <Input type="number" value={assignForm.ctc} onChange={(e) => setAssignForm({ ...assignForm, ctc: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Effective from</Label>
              <Input type="date" value={assignForm.effective_from} onChange={(e) => setAssignForm({ ...assignForm, effective_from: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button onClick={saveAssignment}>Assign salary</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}