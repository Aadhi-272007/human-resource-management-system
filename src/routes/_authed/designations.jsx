import { db } from "@/lib/db";

import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, Pencil, Plus, Trash2 } from "lucide-react";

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
import { asList } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/designations")({
  ssr: false,
  head: () => ({ meta: [{ title: "Designations · AASU" }] }),
  component: DesignationsPage,
});

const EMPTY = { title: "", code: "", department: "", level: "Mid", description: "", status: "Active" };

function DesignationsPage() {
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [blockMessage, setBlockMessage] = useState("");

  const load = async () => {
    const result = await db.entities.Designation.list("-created_date", 200);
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
    setForm({ ...EMPTY, ...row });
    setError("");
    setFormOpen(true);
  };

  const save = async () => {
    setError("");
    if (!form.title.trim()) {
      setError("Designation title is required.");
      return;
    }
    const duplicate = rows.find(
      (r) => r.id !== editing?.id && r.title.trim().toLowerCase() === form.title.trim().toLowerCase(),
    );
    if (duplicate) {
      setError(`A designation named "${form.title}" already exists.`);
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await db.entities.Designation.update(editing.id, form);
        await logAudit({ action: "Designation updated", entity: "Designation", entity_id: editing.id, summary: `${form.title} updated` });
      } else {
        const created = await db.entities.Designation.create(form);
        await logAudit({ action: "Designation created", entity: "Designation", entity_id: created.id, summary: `${form.title} created` });
      }
      setFormOpen(false);
      await Promise.all([load(), options.reload()]);
    } catch (err) {
      setError(err?.message || "Could not save the designation.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const assigned = options.employees.filter((e) => e.designation === confirm.id && e.employment_status !== "Inactive");
    if (assigned.length) {
      setBlockMessage(`${confirm.title} is assigned to ${assigned.length} active employee(s). Reassign them before deleting.`);
      setConfirm(null);
      return;
    }
    await db.entities.Designation.delete(confirm.id);
    await logAudit({ action: "Designation deleted", entity: "Designation", entity_id: confirm.id, summary: `${confirm.title} deleted` });
    setConfirm(null);
    await Promise.all([load(), options.reload()]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="People"
        title="Designations"
        description="Job titles mapped to departments, with seniority levels."
        meta={<span>{rows.length} designations</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Create designation
          </Button>
        }
      />

      {blockMessage && (
        <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs font-medium text-warning" role="alert">{blockMessage}</p>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Title", "Code", "Department", "Level", "Employees", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const department = options.departments.find((d) => d.id === row.department);
                const count = options.employees.filter((e) => e.designation === row.id && e.employment_status !== "Inactive").length;
                return (
                  <TableRow key={row.id} className="hover:bg-secondary/40">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <BadgeCheck className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-[12.5px] font-semibold">{row.title}</span>
                      </div>
                    </TableCell>
                    <TableCell className="num text-[11.5px] text-muted-foreground">{row.code || "—"}</TableCell>
                    <TableCell className="text-[12px]">{department?.name || "—"}</TableCell>
                    <TableCell className="text-[12px]">{row.level || "—"}</TableCell>
                    <TableCell className="num text-[12px]">{count}</TableCell>
                    <TableCell><StatusPill status={row.status} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit designation" onClick={() => openEdit(row)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete designation" onClick={() => setConfirm(row)}>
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
              icon={BadgeCheck}
              title="No designations yet"
              description="Create job titles so employees can be assigned a designation and level."
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Create designation</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit designation" : "Create designation"}</DialogTitle>
            <DialogDescription>Designations describe the role an employee holds.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Senior Software Engineer" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Code</Label>
              <Input value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} className="num" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Level</Label>
              <Select value={form.level} onValueChange={(v) => setForm({ ...form, level: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Entry", "Mid", "Senior", "Lead", "Manager", "Director", "Executive"].map((l) => (
                    <SelectItem key={l} value={l}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Department</Label>
              <Select value={form.department || "none"} onValueChange={(v) => setForm({ ...form, department: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not assigned</SelectItem>
                  {options.departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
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
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Description</Label>
              <Textarea rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create designation"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete designation"
        description={`${confirm?.title} will be removed. Designations assigned to active employees cannot be deleted.`}
        confirmLabel="Delete designation"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}