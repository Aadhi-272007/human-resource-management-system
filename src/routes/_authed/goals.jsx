import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Goal, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, formatDate } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/goals")({
  ssr: false,
  head: () => ({ meta: [{ title: "Employee Goals · AASU" }] }),
  component: GoalsPage,
});

const EMPTY = {
  employee: "",
  cycle: "",
  title: "",
  description: "",
  category: "Business",
  target_metric: "",
  weight: 20,
  progress: 0,
  due_date: "",
  status: "Not Started",
};

function GoalsPage() {
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const result = await db.entities.EmployeeGoal.list("-created_date", 300);
    setRows(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setError("");
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({ ...EMPTY, ...row });
    setError("");
    setFormOpen(true);
  };

  const save = async () => {
    setError("");
    if (!form.employee || !form.title.trim()) {
      setError("Select an employee and enter a goal title.");
      return;
    }
    const weight = Number(form.weight) || 0;
    const progress = Number(form.progress) || 0;
    if (weight < 0 || weight > 100) {
      setError("Weight must be between 0 and 100.");
      return;
    }
    if (progress < 0 || progress > 100) {
      setError("Progress must be between 0 and 100.");
      return;
    }
    const employee = options.employees.find((e) => e.id === form.employee);
    const cycle = options.cycles.find((c) => c.id === form.cycle);
    setSaving(true);
    try {
      const payload = {
        ...form,
        weight,
        progress,
        employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
        cycle_name: cycle?.name || "",
      };
      if (editing) {
        await db.entities.EmployeeGoal.update(editing.id, payload);
        await logAudit({ action: "Goal updated", entity: "EmployeeGoal", entity_id: editing.id, summary: form.title });
      } else {
        const created = await db.entities.EmployeeGoal.create(payload);
        await logAudit({ action: "Goal created", entity: "EmployeeGoal", entity_id: created.id, summary: `${payload.employee_name} · ${form.title}` });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err?.message || "Could not save the goal.");
    } finally {
      setSaving(false);
    }
  };

  const updateProgress = async (row, progress) => {
    const value = Math.max(0, Math.min(100, Number(progress) || 0));
    const status = value >= 100 ? "Completed" : row.status === "Not Started" ? "On Track" : row.status;
    setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, progress: value, status } : item)));
    await db.entities.EmployeeGoal.update(row.id, { progress: value, status });
    await logAudit({ action: "Goal progress updated", entity: "EmployeeGoal", entity_id: row.id, summary: `${row.title} → ${value}%` });
  };

  const remove = async () => {
    await db.entities.EmployeeGoal.delete(confirm.id);
    await logAudit({ action: "Goal deleted", entity: "EmployeeGoal", entity_id: confirm.id, summary: confirm.title });
    setConfirm(null);
    await load();
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Performance"
        title="Employee Goals"
        description="Track goal progress, weight and status against performance cycles."
        meta={<span>{rows.length} goals · {rows.filter((row) => row.status === "Completed").length} completed</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Create goal
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Goal", "Employee", "Cycle", "Category", "Weight", "Progress", "Due", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id} className="hover:bg-secondary/40">
                  <TableCell>
                    <p className="max-w-[220px] truncate text-[12.5px] font-medium">{row.title}</p>
                    {row.target_metric && <p className="max-w-[220px] truncate text-[10.5px] text-muted-foreground">{row.target_metric}</p>}
                  </TableCell>
                  <TableCell className="text-[12px]">{row.employee_name || "—"}</TableCell>
                  <TableCell className="text-[11.5px]">{row.cycle_name || "—"}</TableCell>
                  <TableCell className="text-[12px]">{row.category}</TableCell>
                  <TableCell className="num text-[12px]">{row.weight || 0}%</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${row.progress || 0}%` }} />
                      </div>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={row.progress || 0}
                        onChange={(event) => updateProgress(row, event.target.value)}
                        className="num h-6 w-12 rounded border border-border bg-card px-1 text-[11px]"
                        aria-label={`Progress for ${row.title}`}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="num text-[11px]">{formatDate(row.due_date)}</TableCell>
                  <TableCell><StatusPill status={row.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit goal" onClick={() => openEdit(row)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete goal" onClick={() => setConfirm(row)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={Goal}
              title="No goals set"
              description="Create goals for employees to track progress through the performance cycle."
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Create goal</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit goal" : "Create goal"}</DialogTitle>
            <DialogDescription>Weights across an employee's goals should add up to 100%.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Goal title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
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
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Cycle</Label>
              <Select value={form.cycle || "none"} onValueChange={(v) => setForm({ ...form, cycle: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="No cycle" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No cycle</SelectItem>
                  {options.cycles.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Business", "Technical", "People", "Process", "Learning"].map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Not Started", "On Track", "At Risk", "Completed"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Weight (%)</Label>
              <Input type="number" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Progress (%)</Label>
              <Input type="number" value={form.progress} onChange={(e) => setForm({ ...form, progress: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Target metric</Label>
              <Input value={form.target_metric} onChange={(e) => setForm({ ...form, target_metric: e.target.value })} placeholder="Reduce API latency by 30%" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Due date</Label>
              <Input type="date" value={form.due_date || ""} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Description</Label>
              <Textarea rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create goal"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete goal"
        description={`${confirm?.title} will be removed from the employee's goals.`}
        confirmLabel="Delete goal"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}