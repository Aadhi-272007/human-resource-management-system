import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Target, Trash2 } from "lucide-react";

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
import { asList, formatDate } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/performance")({
  ssr: false,
  head: () => ({ meta: [{ title: "Performance Cycles · AASU" }] }),
  component: PerformancePage,
});

const EMPTY = { name: "", period_type: "Annual", start_date: "", end_date: "", status: "Draft", description: "" };

function PerformancePage() {
  const [cycles, setCycles] = useState([]);
  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const [cycleRows, goalRows, reviewRows] = await Promise.all([
      db.entities.PerformanceCycle.list("-created_date", 100),
      db.entities.EmployeeGoal.list("-created_date", 300),
      db.entities.PerformanceReview.list("-created_date", 300),
    ]);
    setCycles(asList(cycleRows));
    setGoals(asList(goalRows));
    setReviews(asList(reviewRows));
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
    if (!form.name.trim()) {
      setError("Cycle name is required.");
      return;
    }
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      setError("The end date cannot be before the start date.");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await db.entities.PerformanceCycle.update(editing.id, form);
        await logAudit({ action: "Performance cycle updated", entity: "PerformanceCycle", entity_id: editing.id, summary: form.name });
      } else {
        const created = await db.entities.PerformanceCycle.create(form);
        await logAudit({ action: "Performance cycle created", entity: "PerformanceCycle", entity_id: created.id, summary: form.name });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err?.message || "Could not save the cycle.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    await db.entities.PerformanceCycle.delete(confirm.id);
    await logAudit({ action: "Performance cycle deleted", entity: "PerformanceCycle", entity_id: confirm.id, summary: confirm.name });
    setConfirm(null);
    await load();
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Performance"
        title="Performance Cycles"
        description="Review periods that goals, self-assessments and manager reviews are attached to."
        meta={<span>{cycles.length} cycles · {goals.length} goals · {reviews.length} reviews</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Create cycle
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {cycles.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Cycle", "Type", "Period", "Goals", "Reviews", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {cycles.map((row) => (
                <TableRow key={row.id} className="hover:bg-secondary/40">
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Target className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-[12.5px] font-semibold">{row.name}</p>
                        {row.description && <p className="max-w-[260px] truncate text-[10.5px] text-muted-foreground">{row.description}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-[12px]">{row.period_type}</TableCell>
                  <TableCell className="num text-[11px]">{formatDate(row.start_date)} – {formatDate(row.end_date)}</TableCell>
                  <TableCell className="num text-[12px]">{goals.filter((goal) => goal.cycle === row.id).length}</TableCell>
                  <TableCell className="num text-[12px]">{reviews.filter((review) => review.cycle === row.id).length}</TableCell>
                  <TableCell><StatusPill status={row.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit cycle" onClick={() => openEdit(row)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete cycle" onClick={() => setConfirm(row)}>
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
              icon={Target}
              title="No performance cycles"
              description="Create a cycle such as FY26 Annual Review to attach goals and reviews to."
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Create cycle</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit cycle" : "Create cycle"}</DialogTitle>
            <DialogDescription>Cycles group goals and reviews for a defined period.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="FY26 Annual Review" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Type</Label>
              <Select value={form.period_type} onValueChange={(v) => setForm({ ...form, period_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Quarterly", "Half-Yearly", "Annual"].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Draft", "Active", "Review", "Closed"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Start date</Label>
              <Input type="date" value={form.start_date || ""} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">End date</Label>
              <Input type="date" value={form.end_date || ""} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Description</Label>
              <Textarea rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create cycle"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete cycle"
        description={`${confirm?.name} will be removed. Goals and reviews linked to it keep their records but lose the cycle link.`}
        confirmLabel="Delete cycle"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}