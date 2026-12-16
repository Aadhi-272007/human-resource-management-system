import { db } from "@/lib/db";

import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Clock, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList } from "@/lib/format";
import { logAudit } from "@/lib/audit";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/shifts")({
  ssr: false,
  validateSearch: (search) => ({ new: search.new || undefined }),
  head: () => ({ meta: [{ title: "Shifts · AASU" }] }),
  component: ShiftsPage,
});

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const EMPTY = {
  name: "",
  code: "",
  start_time: "09:30",
  end_time: "18:30",
  break_minutes: 60,
  grace_minutes: 15,
  working_days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
  effective_from: "",
  effective_to: "",
  location: "",
  status: "Active",
};

function ShiftsPage() {
  const search = Route.useSearch();
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [formOpen, setFormOpen] = useState(search.new === "1");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = async () => {
    const result = await db.entities.Shift.list("-created_date", 100);
    setRows(asList(result));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setError("");
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({ ...EMPTY, ...row, working_days: row.working_days || [] });
    setError("");
    setFormOpen(true);
  };

  const save = async () => {
    setError("");
    if (!form.name.trim() || !form.start_time || !form.end_time) {
      setError("Shift name, start time and end time are required.");
      return;
    }
    if (form.start_time === form.end_time) {
      setError("Start and end time cannot be the same.");
      return;
    }
    if (!form.working_days.length) {
      setError("Select at least one working day.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        break_minutes: Number(form.break_minutes) || 0,
        grace_minutes: Number(form.grace_minutes) || 0,
      };
      if (editing) {
        await db.entities.Shift.update(editing.id, payload);
        await logAudit({ action: "Shift updated", entity: "Shift", entity_id: editing.id, summary: `${form.name} updated` });
      } else {
        const created = await db.entities.Shift.create(payload);
        await logAudit({ action: "Shift created", entity: "Shift", entity_id: created.id, summary: `${form.name} created` });
      }
      setFormOpen(false);
      await Promise.all([load(), options.reload()]);
    } catch (err) {
      setError(err?.message || "Could not save the shift.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    await db.entities.Shift.delete(confirm.id);
    await logAudit({ action: "Shift deleted", entity: "Shift", entity_id: confirm.id, summary: `${confirm.name} deleted` });
    setConfirm(null);
    await Promise.all([load(), options.reload()]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Workforce"
        title="Shifts"
        description="Working hours, break and grace periods used to calculate late arrivals and overtime."
        meta={<span>{rows.length} shifts configured</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Create shift
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Shift", "Timing", "Break", "Grace", "Working days", "Assigned", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const assigned = options.employees.filter((e) => e.shift === row.id && e.employment_status !== "Inactive").length;
                return (
                  <TableRow key={row.id} className="hover:bg-secondary/40">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <Clock className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <p className="text-[12.5px] font-semibold">{row.name}</p>
                          {row.code && <p className="num text-[10.5px] text-muted-foreground">{row.code}</p>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="num text-[11.5px]">{row.start_time} – {row.end_time}</TableCell>
                    <TableCell className="num text-[11.5px]">{row.break_minutes || 0}m</TableCell>
                    <TableCell className="num text-[11.5px]">{row.grace_minutes || 0}m</TableCell>
                    <TableCell className="text-[11.5px] text-muted-foreground">{(row.working_days || []).join(", ") || "—"}</TableCell>
                    <TableCell className="num text-[12px]">{assigned}</TableCell>
                    <TableCell><StatusPill status={row.status} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit shift" onClick={() => openEdit(row)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete shift" onClick={() => setConfirm(row)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={Clock}
              title="No shifts configured"
              description="Create a shift so attendance can calculate late arrivals, working hours and overtime."
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Create shift</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit shift" : "Create shift"}</DialogTitle>
            <DialogDescription>Attendance uses these timings; there is no universal office start time.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="General Shift" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Code</Label>
              <Input value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} className="num" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Start time</Label>
              <Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">End time</Label>
              <Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Break (minutes)</Label>
              <Input type="number" value={form.break_minutes} onChange={(e) => setForm({ ...form, break_minutes: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Grace period (minutes)</Label>
              <Input type="number" value={form.grace_minutes} onChange={(e) => setForm({ ...form, grace_minutes: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Working days</Label>
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((day) => {
                  const active = form.working_days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          working_days: active ? form.working_days.filter((d) => d !== day) : [...form.working_days, day],
                        })
                      }
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground",
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Effective from</Label>
              <Input type="date" value={form.effective_from || ""} onChange={(e) => setForm({ ...form, effective_from: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Effective to</Label>
              <Input type="date" value={form.effective_to || ""} onChange={(e) => setForm({ ...form, effective_to: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Location</Label>
              <Select value={form.location || "none"} onValueChange={(v) => setForm({ ...form, location: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="All locations" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">All locations</SelectItem>
                  {options.locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create shift"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete shift"
        description={`${confirm?.name} will be removed. Employees assigned to it will have no shift until reassigned.`}
        confirmLabel="Delete shift"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}