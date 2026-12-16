import { db } from "@/lib/db";

import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Building2, Pencil, Plus, Trash2, Users } from "lucide-react";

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

export const Route = createFileRoute("/_authed/departments")({
  ssr: false,
  validateSearch: (search) => ({ new: search.new || undefined }),
  head: () => ({ meta: [{ title: "Departments · AASU" }] }),
  component: DepartmentsPage,
});

const EMPTY = { name: "", code: "", description: "", parent_department: "", head_employee: "", location: "", cost_centre: "", status: "Active" };

function DepartmentsPage() {
  const search = Route.useSearch();
  const options = useOrgOptions();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(search.new === "1");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [blockMessage, setBlockMessage] = useState("");

  const load = async () => {
    const rows = await db.entities.Department.list("-created_date", 200);
    setDepartments(asList(rows));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const headcount = useMemo(() => {
    const map = {};
    options.employees
      .filter((e) => e.employment_status === "Active")
      .forEach((employee) => {
        map[employee.department] = (map[employee.department] || 0) + 1;
      });
    return map;
  }, [options.employees]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setError("");
    setFormOpen(true);
  };

  const openEdit = (department) => {
    setEditing(department);
    setForm({ ...EMPTY, ...department });
    setError("");
    setFormOpen(true);
  };

  const save = async () => {
    setError("");
    if (!form.name.trim()) {
      setError("Department name is required.");
      return;
    }
    const duplicate = departments.find(
      (d) => d.id !== editing?.id && d.name.trim().toLowerCase() === form.name.trim().toLowerCase(),
    );
    if (duplicate) {
      setError(`A department named "${form.name}" already exists.`);
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await db.entities.Department.update(editing.id, form);
        await logAudit({ action: "Department updated", entity: "Department", entity_id: editing.id, summary: `${form.name} updated` });
      } else {
        const created = await db.entities.Department.create(form);
        await logAudit({ action: "Department created", entity: "Department", entity_id: created.id, summary: `${form.name} created` });
      }
      setFormOpen(false);
      await Promise.all([load(), options.reload()]);
    } catch (err) {
      setError(err?.message || "Could not save the department.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const assigned = options.employees.filter((e) => e.department === confirm.id && e.employment_status !== "Inactive");
    if (assigned.length) {
      setBlockMessage(
        `${confirm.name} still has ${assigned.length} active employee(s). Reassign them to another department before deleting.`,
      );
      setConfirm(null);
      return;
    }
    await db.entities.Department.delete(confirm.id);
    await logAudit({ action: "Department deleted", entity: "Department", entity_id: confirm.id, summary: `${confirm.name} deleted` });
    setConfirm(null);
    await Promise.all([load(), options.reload()]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="People"
        title="Departments"
        description="Organisational units, their heads and current headcount."
        meta={<span>{departments.length} departments · {options.employees.filter((e) => e.employment_status === "Active").length} active employees</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Create department
          </Button>
        }
      />

      {blockMessage && (
        <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs font-medium text-warning" role="alert">{blockMessage}</p>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {departments.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Department", "Code", "Head", "Parent unit", "Location", "Active employees", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {departments.map((department) => {
                const head = options.employees.find((e) => e.id === department.head_employee);
                const parent = departments.find((d) => d.id === department.parent_department);
                const location = options.locations.find((l) => l.id === department.location);
                return (
                  <TableRow key={department.id} className="hover:bg-secondary/40">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <Building2 className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-semibold">{department.name}</p>
                          {department.description && <p className="truncate text-[11px] text-muted-foreground">{department.description}</p>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="num text-[11.5px] text-muted-foreground">{department.code || "—"}</TableCell>
                    <TableCell className="text-[12px]">{head ? `${head.first_name} ${head.last_name}` : "—"}</TableCell>
                    <TableCell className="text-[12px]">{parent?.name || "—"}</TableCell>
                    <TableCell className="text-[12px]">{location?.name || "—"}</TableCell>
                    <TableCell className="num text-[12px]">{headcount[department.id] || 0}</TableCell>
                    <TableCell><StatusPill status={department.status} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit department" onClick={() => openEdit(department)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete department" onClick={() => setConfirm(department)}>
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
              icon={Building2}
              title={loading ? "Loading departments…" : "No departments yet"}
              description="Create your first department to group employees, designations and reporting lines."
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Create department</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit department" : "Create department"}</DialogTitle>
            <DialogDescription>Departments group employees and drive headcount reporting.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Engineering" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Code</Label>
              <Input value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} className="num" placeholder="ENG" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Cost centre</Label>
              <Input value={form.cost_centre || ""} onChange={(e) => setForm({ ...form, cost_centre: e.target.value })} className="num" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Department head</Label>
              <Select value={form.head_employee || "none"} onValueChange={(v) => setForm({ ...form, head_employee: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select head" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not assigned</SelectItem>
                  {options.employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Parent unit</Label>
              <Select value={form.parent_department || "none"} onValueChange={(v) => setForm({ ...form, parent_department: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Top level" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Top level</SelectItem>
                  {departments.filter((d) => d.id !== editing?.id).map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Location</Label>
              <Select value={form.location || "none"} onValueChange={(v) => setForm({ ...form, location: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select location" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not assigned</SelectItem>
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
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Description</Label>
              <Textarea rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create department"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete department"
        description={`Deleting ${confirm?.name} cannot be undone. Departments with active employees cannot be deleted.`}
        confirmLabel="Delete department"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}