import { db } from "@/lib/db";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import { logAudit } from "@/lib/audit";

const EMPTY = {
  name: "",
  code: "",
  annual_quota: 0,
  paid: true,
  carry_forward: false,
  max_consecutive_days: "",
  requires_approval: true,
  status: "Active",
};

export default function LeaveTypesPanel({ leaveTypes, onChanged }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const save = async () => {
    setError("");
    if (!form.name.trim()) {
      setError("Leave type name is required.");
      return;
    }
    if (leaveTypes.some((type) => type.name.trim().toLowerCase() === form.name.trim().toLowerCase())) {
      setError("A leave type with this name already exists.");
      return;
    }
    setSaving(true);
    try {
      await db.entities.LeaveType.create({
        ...form,
        annual_quota: Number(form.annual_quota) || 0,
        max_consecutive_days: form.max_consecutive_days ? Number(form.max_consecutive_days) : undefined,
      });
      await logAudit({ action: "Leave type created", entity: "LeaveType", summary: `${form.name} created` });
      setOpen(false);
      setForm(EMPTY);
      await onChanged();
    } catch (err) {
      setError(err?.message || "Could not create the leave type.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    await db.entities.LeaveType.delete(confirm.id);
    await logAudit({ action: "Leave type deleted", entity: "LeaveType", entity_id: confirm.id, summary: `${confirm.name} deleted` });
    setConfirm(null);
    await onChanged();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[12px] text-muted-foreground">Quotas and rules applied when leave balances are initialised.</p>
        <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => { setForm(EMPTY); setError(""); setOpen(true); }}>
          <Plus className="h-3.5 w-3.5" /> Add leave type
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {leaveTypes.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Leave type", "Code", "Annual quota", "Paid", "Carry forward", "Max consecutive", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaveTypes.map((type) => (
                <TableRow key={type.id}>
                  <TableCell className="text-[12.5px] font-medium">{type.name}</TableCell>
                  <TableCell className="num text-[11.5px] text-muted-foreground">{type.code || "—"}</TableCell>
                  <TableCell className="num text-[12px]">{type.annual_quota ?? 0}</TableCell>
                  <TableCell className="text-[12px]">{type.paid ? "Paid" : "Unpaid"}</TableCell>
                  <TableCell className="text-[12px]">{type.carry_forward ? "Yes" : "No"}</TableCell>
                  <TableCell className="num text-[12px]">{type.max_consecutive_days ?? "—"}</TableCell>
                  <TableCell><StatusPill status={type.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete leave type" onClick={() => setConfirm(type)}>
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
              compact
              icon={Plus}
              title="No leave types configured"
              description="Add annual, casual, sick and unpaid leave types to start accepting requests."
              action={<Button size="sm" className="gap-1.5" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add leave type</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add leave type</DialogTitle>
            <DialogDescription>Configure how much leave is granted and how it behaves.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Annual Leave" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Code</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="num" placeholder="AL" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Annual quota (days)</Label>
              <Input type="number" value={form.annual_quota} onChange={(e) => setForm({ ...form, annual_quota: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Max consecutive days</Label>
              <Input type="number" value={form.max_consecutive_days} onChange={(e) => setForm({ ...form, max_consecutive_days: e.target.value })} placeholder="Optional" />
            </div>
            <div className="flex flex-col gap-3 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[12px]">Paid leave</span>
                <Switch checked={form.paid} onCheckedChange={(v) => setForm({ ...form, paid: v })} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[12px]">Carry forward</span>
                <Switch checked={form.carry_forward} onCheckedChange={(v) => setForm({ ...form, carry_forward: v })} />
              </div>
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Create leave type"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete leave type"
        description={`${confirm?.name} will be removed from the leave configuration.`}
        confirmLabel="Delete"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}