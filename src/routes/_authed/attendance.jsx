import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck, CheckCircle2, Clock, Download, LogIn, LogOut, Plus, Wrench } from "lucide-react";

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
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, downloadCsv, formatDate, formatMinutes, formatTime, todayISO } from "@/lib/format";
import { combineDateTime, evaluateAttendance } from "@/lib/attendance";
import { logAudit, pushNotification } from "@/lib/audit";

export const Route = createFileRoute("/_authed/attendance")({
  ssr: false,
  head: () => ({ meta: [{ title: "Attendance · AASU" }] }),
  component: AttendancePage,
});

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

function AttendancePage() {
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [markOpen, setMarkOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [form, setForm] = useState({ employee: "", date: todayISO(), check_in: nowTime(), check_out: "", notes: "" });
  const [correction, setCorrection] = useState({ employee: "", date: todayISO(), check_in: "", check_out: "", reason: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [attendance, fixes] = await Promise.all([
      db.entities.Attendance.list("-date", 500),
      db.entities.AttendanceCorrection.list("-created_date", 200),
    ]);
    setRows(asList(attendance));
    setCorrections(asList(fixes));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const today = todayISO();
  const todaysRows = rows.filter((row) => row.date === today);
  const monthRows = rows.filter((row) => String(row.date || "").startsWith(month));
  const activeEmployees = options.employees.filter((e) => e.employment_status === "Active");
  const shiftFor = (employeeId) => options.shifts.find((s) => s.id === options.employees.find((e) => e.id === employeeId)?.shift);
  const employeeFor = (id) => options.employees.find((e) => e.id === id);

  const stats = useMemo(
    () => [
      { label: "Present today", value: todaysRows.filter((r) => ["Present", "Late", "Remote"].includes(r.status)).length },
      { label: "Late arrivals", value: todaysRows.filter((r) => r.status === "Late").length },
      { label: "Not marked", value: Math.max(0, activeEmployees.length - todaysRows.length) },
      { label: "Pending corrections", value: corrections.filter((c) => c.status === "Pending").length },
    ],
    [todaysRows, activeEmployees.length, corrections],
  );

  const saveCheckIn = async () => {
    setError("");
    if (!form.employee) {
      setError("Select an employee.");
      return;
    }
    const existing = rows.find((row) => row.employee === form.employee && row.date === form.date);
    if (existing) {
      setError("Attendance is already recorded for this employee on this date.");
      return;
    }
    const employee = employeeFor(form.employee);
    const shift = shiftFor(form.employee);
    const checkIn = combineDateTime(form.date, form.check_in);
    const checkOut = form.check_out ? combineDateTime(form.date, form.check_out) : null;
    if (checkOut && new Date(checkOut) <= new Date(checkIn)) {
      setError("Check-out must be after check-in.");
      return;
    }
    const evaluation = evaluateAttendance({ shift, date: form.date, checkIn, checkOut });
    setSaving(true);
    try {
      await db.entities.Attendance.create({
        employee: form.employee,
        employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
        employee_code: employee?.employee_code || "",
        date: form.date,
        check_in: checkIn,
        check_out: checkOut,
        shift: shift?.id || "",
        notes: form.notes,
        source: "Web",
        ...evaluation,
      });
      await logAudit({
        action: "Attendance marked",
        entity: "Attendance",
        summary: `${employee?.first_name || ""} ${employee?.last_name || ""} checked in on ${form.date}`,
      });
      setMarkOpen(false);
      setForm({ employee: "", date: todayISO(), check_in: nowTime(), check_out: "", notes: "" });
      await load();
    } catch (err) {
      setError(err?.message || "Could not record attendance.");
    } finally {
      setSaving(false);
    }
  };

  const checkOut = async (row) => {
    const shift = options.shifts.find((s) => s.id === row.shift) || shiftFor(row.employee);
    const checkOutValue = new Date().toISOString();
    const evaluation = evaluateAttendance({ shift, date: row.date, checkIn: row.check_in, checkOut: checkOutValue });
    await db.entities.Attendance.update(row.id, {
      check_out: checkOutValue,
      ...evaluation,
    });
    await logAudit({
      action: "Attendance check-out",
      entity: "Attendance",
      entity_id: row.id,
      summary: `${row.employee_name} checked out`,
    });
    await load();
  };

  const submitCorrection = async () => {
    setError("");
    if (!correction.employee || !correction.reason.trim()) {
      setError("Select an employee and provide a reason.");
      return;
    }
    const employee = employeeFor(correction.employee);
    const attendance = rows.find((row) => row.employee === correction.employee && row.date === correction.date);
    setSaving(true);
    try {
      await db.entities.AttendanceCorrection.create({
        employee: correction.employee,
        employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
        attendance: attendance?.id || "",
        date: correction.date,
        requested_check_in: correction.check_in,
        requested_check_out: correction.check_out,
        reason: correction.reason,
        status: "Pending",
      });
      await pushNotification({
        title: "Attendance correction requested",
        message: `${employee?.first_name || "An employee"} requested a correction for ${correction.date}.`,
        type: "Attendance",
        severity: "Warning",
        link: "/attendance",
      });
      await logAudit({
        action: "Attendance correction requested",
        entity: "AttendanceCorrection",
        summary: `${employee?.first_name || ""} ${employee?.last_name || ""} · ${correction.date}`,
      });
      setCorrectionOpen(false);
      setCorrection({ employee: "", date: todayISO(), check_in: "", check_out: "", reason: "" });
      await load();
    } catch (err) {
      setError(err?.message || "Could not submit the correction request.");
    } finally {
      setSaving(false);
    }
  };

  const decide = async (request, status) => {
    const employee = employeeFor(request.employee);
    const shift = shiftFor(request.employee);
    const checkIn = combineDateTime(request.date, request.requested_check_in);
    const checkOut = request.requested_check_out ? combineDateTime(request.date, request.requested_check_out) : null;
    const evaluation = evaluateAttendance({ shift, date: request.date, checkIn, checkOut });

    if (status === "Approved") {
      const payload = {
        employee: request.employee,
        employee_name: request.employee_name || `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
        employee_code: employee?.employee_code || "",
        date: request.date,
        check_in: checkIn,
        check_out: checkOut,
        shift: shift?.id || "",
        source: "Correction",
        ...evaluation,
      };
      if (request.attendance) {
        await db.entities.Attendance.update(request.attendance, payload);
      } else {
        const existing = rows.find((row) => row.employee === request.employee && row.date === request.date);
        if (existing) await db.entities.Attendance.update(existing.id, payload);
        else await db.entities.Attendance.create(payload);
      }
    }

    await db.entities.AttendanceCorrection.update(request.id, {
      status,
      reviewed_by: "HR admin",
      decided_at: new Date().toISOString(),
    });
    await logAudit({
      action: `Attendance correction ${status.toLowerCase()}`,
      entity: "AttendanceCorrection",
      entity_id: request.id,
      summary: `${request.employee_name} · ${request.date}`,
    });
    await load();
  };

  const exportMonth = () => {
    downloadCsv(`aasu-attendance-${month}.csv`, [
      ["Employee", "Employee ID", "Date", "Check-in", "Check-out", "Hours", "Overtime (min)", "Late (min)", "Status"],
      ...monthRows.map((row) => [
        row.employee_name,
        row.employee_code,
        row.date,
        formatTime(row.check_in),
        formatTime(row.check_out),
        formatMinutes(row.worked_minutes),
        row.overtime_minutes || 0,
        row.late_minutes || 0,
        row.status,
      ]),
    ]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Workforce"
        title="Attendance"
        description="Daily check-ins, working hours and corrections, calculated against each employee's assigned shift."
        meta={<span>{today} · {todaysRows.length} records today</span>}
        actions={
          <>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={exportMonth}>
              <Download className="h-3.5 w-3.5" /> Monthly report
            </Button>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setError(""); setCorrectionOpen(true); }}>
              <Wrench className="h-3.5 w-3.5" /> Request correction
            </Button>
            <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setError(""); setMarkOpen(true); }}>
              <Plus className="h-3.5 w-3.5" /> Mark attendance
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="border-b border-r border-border p-4 last:border-r-0 sm:border-b-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
            <p className="num mt-2 text-[24px] font-semibold leading-none">{stat.value}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="today">
        <TabsList className="flex h-auto justify-start gap-1 bg-transparent p-0">
          {[["today", "Today"], ["records", "All records"], ["corrections", "Corrections"]].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-8 rounded-md border border-border bg-card px-3 text-[11.5px] data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="today" className="mt-4">
          <SectionCard title="Today's attendance" description={today} icon={CalendarCheck} bodyClassName="p-0">
            <AttendanceTable rows={todaysRows} onCheckOut={checkOut} emptyLabel="No attendance marked today." />
          </SectionCard>
        </TabsContent>

        <TabsContent value="records" className="mt-4 space-y-3">
          <div className="flex items-center gap-2">
            <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Month</Label>
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 w-[160px] bg-card text-[12.5px]" />
            <span className="num text-[11px] text-muted-foreground">{monthRows.length} records</span>
          </div>
          <SectionCard title="Attendance records" icon={Clock} bodyClassName="p-0">
            <AttendanceTable rows={monthRows} onCheckOut={checkOut} emptyLabel="No attendance records for this month." />
          </SectionCard>
        </TabsContent>

        <TabsContent value="corrections" className="mt-4">
          <SectionCard title="Correction requests" description="Approve to update the attendance record" icon={Wrench} bodyClassName="p-0">
            {corrections.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Employee", "Date", "Requested in", "Requested out", "Reason", "Status", ""].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {corrections.map((request) => (
                    <TableRow key={request.id}>
                      <TableCell className="text-[12px] font-medium">{request.employee_name}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatDate(request.date)}</TableCell>
                      <TableCell className="num text-[11.5px]">{request.requested_check_in || "—"}</TableCell>
                      <TableCell className="num text-[11.5px]">{request.requested_check_out || "—"}</TableCell>
                      <TableCell className="max-w-[220px] truncate text-[11.5px] text-muted-foreground">{request.reason}</TableCell>
                      <TableCell><StatusPill status={request.status} /></TableCell>
                      <TableCell>
                        {request.status === "Pending" && (
                          <div className="flex justify-end gap-1">
                            <Button variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => decide(request, "Approved")}>
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 text-[11px] text-danger" onClick={() => decide(request, "Rejected")}>
                              Reject
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4">
                <EmptyState compact icon={Wrench} title="No correction requests" description="Employees can request a correction when a check-in or check-out is wrong." />
              </div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      <Dialog open={markOpen} onOpenChange={setMarkOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Mark attendance</DialogTitle>
            <DialogDescription>Late arrival, working hours and overtime are calculated from the employee's assigned shift.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Employee</Label>
              <Select value={form.employee || "none"} onValueChange={(v) => setForm({ ...form, employee: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select employee</SelectItem>
                  {activeEmployees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name} · {e.employee_code || "no code"}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Date</Label>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Check-in</Label>
              <Input type="time" value={form.check_in} onChange={(e) => setForm({ ...form, check_in: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Check-out (optional)</Label>
              <Input type="time" value={form.check_out} onChange={(e) => setForm({ ...form, check_out: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Notes</Label>
              <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMarkOpen(false)}>Cancel</Button>
            <Button onClick={saveCheckIn} disabled={saving}>{saving ? "Saving…" : "Record attendance"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Request attendance correction</DialogTitle>
            <DialogDescription>Submitted requests wait for approval before the attendance record changes.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Employee</Label>
              <Select value={correction.employee || "none"} onValueChange={(v) => setCorrection({ ...correction, employee: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select employee</SelectItem>
                  {options.employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Date</Label>
              <Input type="date" value={correction.date} onChange={(e) => setCorrection({ ...correction, date: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Correct check-in</Label>
              <Input type="time" value={correction.check_in} onChange={(e) => setCorrection({ ...correction, check_in: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Correct check-out</Label>
              <Input type="time" value={correction.check_out} onChange={(e) => setCorrection({ ...correction, check_out: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Reason</Label>
              <Textarea rows={2} value={correction.reason} onChange={(e) => setCorrection({ ...correction, reason: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCorrectionOpen(false)}>Cancel</Button>
            <Button onClick={submitCorrection} disabled={saving}>{saving ? "Submitting…" : "Submit request"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AttendanceTable({ rows, onCheckOut, emptyLabel }) {
  if (!rows.length) {
    return (
      <div className="p-4">
        <EmptyState compact icon={CalendarCheck} title={emptyLabel} description="Mark attendance to start tracking working hours." />
      </div>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-secondary/50 hover:bg-secondary/50">
          {["Employee", "Date", "Check-in", "Check-out", "Hours", "Overtime", "Status", ""].map((h) => (
            <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} className="hover:bg-secondary/40">
            <TableCell>
              <p className="text-[12.5px] font-medium">{row.employee_name || "—"}</p>
              <p className="num text-[10.5px] text-muted-foreground">{row.employee_code || ""}</p>
            </TableCell>
            <TableCell className="num text-[11.5px]">{formatDate(row.date)}</TableCell>
            <TableCell className="num text-[11.5px]">{row.check_in ? formatTime(row.check_in) : "—"}</TableCell>
            <TableCell className="num text-[11.5px]">{row.check_out ? formatTime(row.check_out) : "—"}</TableCell>
            <TableCell className="num text-[11.5px]">{formatMinutes(row.worked_minutes)}</TableCell>
            <TableCell className="num text-[11.5px]">{row.overtime_minutes ? formatMinutes(row.overtime_minutes) : "—"}</TableCell>
            <TableCell><StatusPill status={row.status} /></TableCell>
            <TableCell>
              {row.check_in && !row.check_out && (
                <Button variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => onCheckOut(row)}>
                  <LogOut className="h-3 w-3" /> Check out
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}