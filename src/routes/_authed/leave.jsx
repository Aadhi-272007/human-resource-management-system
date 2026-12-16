import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, CalendarPlus, CheckCircle2, Download, Plus, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import LeaveCalendar from "@/components/leave/LeaveCalendar";
import LeaveTypesPanel from "@/components/leave/LeaveTypesPanel";
import LeaveBalancesPanel from "@/components/leave/LeaveBalancesPanel";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, daysBetween, downloadCsv, formatDate, todayISO } from "@/lib/format";
import { logAudit, pushNotification } from "@/lib/audit";

export const Route = createFileRoute("/_authed/leave")({
  ssr: false,
  validateSearch: (search) => ({ tab: search.tab || undefined }),
  head: () => ({ meta: [{ title: "Leave Management · AASU" }] }),
  component: LeavePage,
});

const YEAR = new Date().getFullYear();

function LeavePage() {
  const search = Route.useSearch();
  const options = useOrgOptions();
  const [requests, setRequests] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [balances, setBalances] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [applyOpen, setApplyOpen] = useState(false);
  const [form, setForm] = useState({ employee: "", leave_type: "", start_date: "", end_date: "", reason: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [requestRows, typeRows, balanceRows, holidayRows] = await Promise.all([
      db.entities.LeaveRequest.list("-created_date", 300),
      db.entities.LeaveType.list("-created_date", 100),
      db.entities.LeaveBalance.list("-created_date", 500),
      db.entities.Holiday.list("date", 200),
    ]);
    setRequests(asList(requestRows));
    setLeaveTypes(asList(typeRows));
    setBalances(asList(balanceRows));
    setHolidays(asList(holidayRows));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = requests.filter((request) => request.status === "Pending");
  const approvedOrPending = requests.filter((request) => ["Approved", "Pending"].includes(request.status));

  const remainingFor = (employeeId, leaveTypeId) => {
    const type = leaveTypes.find((t) => t.id === leaveTypeId);
    const balance = balances.find(
      (b) => b.employee === employeeId && b.leave_type === leaveTypeId && Number(b.year) === new Date().getFullYear(),
    );
    const allocated = Number(balance?.allocated ?? type?.annual_quota ?? 0);
    const used = Number(balance?.used ?? 0);
    return { remaining: allocated - used, allocated, used, type };
  };

  const submitRequest = async () => {
    setError("");
    if (!form.employee || !form.leave_type || !form.start_date || !form.end_date) {
      setError("Employee, leave type and both dates are required.");
      return;
    }
    if (form.end_date < form.start_date) {
      setError("The end date cannot be before the start date.");
      return;
    }
    const days = daysBetween(form.start_date, form.end_date);
    const employee = options.employees.find((e) => e.id === form.employee);
    const type = leaveTypes.find((t) => t.id === form.leave_type);
    if (type?.max_consecutive_days && days > Number(type.max_consecutive_days)) {
      setError(`${type.name} allows a maximum of ${type.max_consecutive_days} consecutive days.`);
      return;
    }
    const overlap = approvedOrPending.find(
      (request) =>
        request.employee === form.employee &&
        request.start_date <= form.end_date &&
        request.end_date >= form.start_date,
    );
    if (overlap) {
      setError(`This overlaps an existing ${overlap.status.toLowerCase()} request (${formatDate(overlap.start_date)} – ${formatDate(overlap.end_date)}).`);
      return;
    }
    const { remaining } = remainingFor(form.employee, form.leave_type);
    if (days > remaining) {
      setError(`Insufficient balance: ${remaining} day(s) remaining for ${type?.name || "this leave type"}.`);
      return;
    }

    setSaving(true);
    try {
      await db.entities.LeaveRequest.create({
        employee: form.employee,
        employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
        employee_code: employee?.employee_code || "",
        leave_type: form.leave_type,
        leave_type_name: type?.name || "",
        start_date: form.start_date,
        end_date: form.end_date,
        days,
        reason: form.reason,
        status: type?.requires_approval === false ? "Approved" : "Pending",
        applied_on: new Date().toISOString(),
      });
      await pushNotification({
        title: "Leave request submitted",
        message: `${employee?.first_name} ${employee?.last_name} requested ${days} day(s) of ${type?.name} from ${formatDate(form.start_date)}.`,
        type: "Leave",
        severity: "Info",
        link: "/leave",
      });
      await logAudit({
        action: "Leave requested",
        entity: "LeaveRequest",
        summary: `${employee?.first_name} ${employee?.last_name} · ${days} day(s) ${type?.name}`,
      });
      setApplyOpen(false);
      setForm({ employee: "", leave_type: "", start_date: "", end_date: "", reason: "" });
      await load();
    } catch (err) {
      setError(err?.message || "Could not submit the leave request.");
    } finally {
      setSaving(false);
    }
  };

  const decide = async (request, status) => {
    await db.entities.LeaveRequest.update(request.id, {
      status,
      reviewed_by: "HR admin",
      decided_at: new Date().toISOString(),
    });

    if (status === "Approved") {
      const balance = balances.find(
        (b) => b.employee === request.employee && b.leave_type === request.leave_type && Number(b.year) === new Date().getFullYear(),
      );
      if (balance) {
        await db.entities.LeaveBalance.update(balance.id, {
          used: (Number(balance.used) || 0) + (Number(request.days) || 0),
        });
      } else {
        const type = leaveTypes.find((t) => t.id === request.leave_type);
        await db.entities.LeaveBalance.create({
          employee: request.employee,
          employee_name: request.employee_name,
          leave_type: request.leave_type,
          leave_type_name: request.leave_type_name,
          year: new Date().getFullYear(),
          allocated: Number(type?.annual_quota) || 0,
          used: Number(request.days) || 0,
        });
      }
    }

    await pushNotification({
      title: `Leave ${status.toLowerCase()}`,
      message: `${request.employee_name}'s ${request.leave_type_name} request (${formatDate(request.start_date)} – ${formatDate(request.end_date)}) was ${status.toLowerCase()}.`,
      type: "Leave",
      severity: status === "Approved" ? "Info" : "Warning",
      link: "/leave",
    });
    await logAudit({
      action: `Leave ${status.toLowerCase()}`,
      entity: "LeaveRequest",
      entity_id: request.id,
      summary: `${request.employee_name} · ${request.days} day(s)`,
    });
    await load();
  };

  const cancel = async (request) => {
    await db.entities.LeaveRequest.update(request.id, { status: "Cancelled", decided_at: new Date().toISOString() });
    if (request.status === "Approved") {
      const balance = balances.find(
        (b) => b.employee === request.employee && b.leave_type === request.leave_type && Number(b.year) === new Date().getFullYear(),
      );
      if (balance) {
        await db.entities.LeaveBalance.update(balance.id, {
          used: Math.max(0, (Number(balance.used) || 0) - (Number(request.days) || 0)),
        });
      }
    }
    await logAudit({ action: "Leave cancelled", entity: "LeaveRequest", entity_id: request.id, summary: `${request.employee_name} cancelled leave` });
    await load();
  };

  const exportRequests = () => {
    downloadCsv(`aasu-leave-${todayISO()}.csv`, [
      ["Employee", "Leave type", "From", "To", "Days", "Status", "Reason"],
      ...requests.map((request) => [
        request.employee_name,
        request.leave_type_name,
        request.start_date,
        request.end_date,
        request.days,
        request.status,
        request.reason,
      ]),
    ]);
  };

  const calendarLeaves = useMemo(
    () => requests.filter((request) => ["Approved", "Pending"].includes(request.status)),
    [requests],
  );

  const requestTable = (rows, actions) => (
    <Table>
      <TableHeader>
        <TableRow className="bg-secondary/50 hover:bg-secondary/50">
          {["Employee", "Leave type", "From", "To", "Days", "Reason", "Status", ""].map((h) => (
            <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((request) => (
          <TableRow key={request.id} className="hover:bg-secondary/40">
            <TableCell>
              <p className="text-[12.5px] font-medium">{request.employee_name}</p>
              <p className="num text-[10.5px] text-muted-foreground">{request.employee_code || ""}</p>
            </TableCell>
            <TableCell className="text-[12px]">{request.leave_type_name}</TableCell>
            <TableCell className="num text-[11.5px]">{formatDate(request.start_date)}</TableCell>
            <TableCell className="num text-[11.5px]">{formatDate(request.end_date)}</TableCell>
            <TableCell className="num text-[12px]">{request.days}</TableCell>
            <TableCell className="max-w-[200px] truncate text-[11.5px] text-muted-foreground">{request.reason || "—"}</TableCell>
            <TableCell><StatusPill status={request.status} /></TableCell>
            <TableCell>
              <div className="flex justify-end gap-1">{actions(request)}</div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Workforce"
        title="Leave Management"
        description="Requests, approvals, balances and the team leave calendar, validated against configured leave types."
        meta={<span>{pending.length} pending · {requests.filter((r) => r.status === "Approved").length} approved</span>}
        actions={
          <>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={exportRequests}>
              <Download className="h-3.5 w-3.5" /> Export
            </Button>
            <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setError(""); setApplyOpen(true); }}>
              <CalendarPlus className="h-3.5 w-3.5" /> Apply for leave
            </Button>
          </>
        }
      />

      <Tabs defaultValue={search.tab || "pending"}>
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-transparent p-0">
          {[
            ["pending", `Pending Approvals${pending.length ? ` (${pending.length})` : ""}`],
            ["requests", "All Requests"],
            ["calendar", "Leave Calendar"],
            ["types", "Leave Types"],
            ["balances", "Leave Balances"],
          ].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-8 rounded-md border border-border bg-card px-3 text-[11.5px] data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="pending" className="mt-4">
          <SectionCard title="Pending approvals" description="Approve or reject submitted requests" icon={CheckCircle2} bodyClassName="p-0">
            {pending.length ? (
              requestTable(pending, (request) => (
                <>
                  <Button variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => decide(request, "Approved")}>
                    <CheckCircle2 className="h-3 w-3" /> Approve
                  </Button>
                  <Button variant="ghost" size="sm" className="h-7 gap-1 text-[11px] text-danger" onClick={() => decide(request, "Rejected")}>
                    <XCircle className="h-3 w-3" /> Reject
                  </Button>
                </>
              ))
            ) : (
              <div className="p-4">
                <EmptyState compact icon={CheckCircle2} title="No pending requests" description="Leave requests awaiting a decision appear here." />
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="requests" className="mt-4">
          <SectionCard title="All leave requests" description="Full history across every status" icon={CalendarDays} bodyClassName="p-0">
            {requests.length ? (
              requestTable(requests, (request) =>
                ["Pending", "Approved"].includes(request.status) ? (
                  <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground" onClick={() => cancel(request)}>
                    Cancel
                  </Button>
                ) : null,
              )
            ) : (
              <div className="p-4">
                <EmptyState
                  compact
                  icon={CalendarDays}
                  title="No leave requests yet"
                  description="Apply for leave to see it tracked here."
                  action={<Button size="sm" className="gap-1.5" onClick={() => setApplyOpen(true)}><Plus className="h-3.5 w-3.5" /> Apply for leave</Button>}
                />
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <SectionCard title="Team leave calendar" description="Approved and pending leave with company holidays" icon={CalendarDays}>
            <LeaveCalendar leaves={calendarLeaves} holidays={holidays} month={month} onMonthChange={setMonth} />
          </SectionCard>
        </TabsContent>

        <TabsContent value="types" className="mt-4">
          <LeaveTypesPanel leaveTypes={leaveTypes} onChanged={load} />
        </TabsContent>

        <TabsContent value="balances" className="mt-4">
          <LeaveBalancesPanel
            balances={balances}
            leaveTypes={leaveTypes}
            employees={options.employees}
            year={YEAR}
            onChanged={load}
          />
        </TabsContent>
      </Tabs>

      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Apply for leave</DialogTitle>
            <DialogDescription>Overlaps and available balance are checked before the request is submitted.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Employee</Label>
              <Select value={form.employee || "none"} onValueChange={(v) => setForm({ ...form, employee: v === "none" ? "" : v })}>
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
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Leave type</Label>
              <Select value={form.leave_type || "none"} onValueChange={(v) => setForm({ ...form, leave_type: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select leave type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select leave type</SelectItem>
                  {leaveTypes.filter((t) => t.status !== "Inactive").map((type) => (
                    <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.employee && form.leave_type && (
                <p className="num mt-1 text-[10.5px] text-muted-foreground">
                  {remainingFor(form.employee, form.leave_type).remaining} day(s) remaining
                </p>
              )}
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">From</Label>
              <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">To</Label>
              <Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Reason</Label>
              <Textarea rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApplyOpen(false)}>Cancel</Button>
            <Button onClick={submitRequest} disabled={saving}>{saving ? "Submitting…" : "Submit request"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}