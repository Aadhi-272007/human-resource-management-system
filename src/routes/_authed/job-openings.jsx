import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Briefcase, Pencil, Plus, Trash2 } from "lucide-react";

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
import { asList, formatDate, money, todayISO } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/job-openings")({
  ssr: false,
  validateSearch: (search) => ({ new: search.new || undefined }),
  head: () => ({ meta: [{ title: "Job Openings · AASU" }] }),
  component: JobOpeningsPage,
});

const EMPTY = {
  title: "",
  code: "",
  department: "",
  designation: "",
  location: "",
  employment_type: "Full-time",
  openings: 1,
  description: "",
  responsibilities: "",
  requirements: "",
  required_skills: "",
  preferred_skills: "",
  min_experience_years: 0,
  salary_min: "",
  salary_max: "",
  status: "Open",
  posted_date: todayISO(),
  closing_date: "",
  hiring_manager: "",
};

function JobOpeningsPage() {
  const search = Route.useSearch();
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [applications, setApplications] = useState([]);
  const [formOpen, setFormOpen] = useState(search.new === "1");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const [jobRows, appRows] = await Promise.all([
      db.entities.JobOpening.list("-created_date", 200),
      db.entities.Application.list("-created_date", 500),
    ]);
    setRows(asList(jobRows));
    setApplications(asList(appRows));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY, posted_date: todayISO() });
    setError("");
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      ...EMPTY,
      ...row,
      required_skills: (row.required_skills || []).join(", "),
      preferred_skills: (row.preferred_skills || []).join(", "),
    });
    setError("");
    setFormOpen(true);
  };

  const save = async () => {
    setError("");
    if (!form.title.trim()) {
      setError("Job title is required.");
      return;
    }
    if (form.salary_min && form.salary_max && Number(form.salary_min) > Number(form.salary_max)) {
      setError("Minimum salary cannot exceed maximum salary.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        openings: Number(form.openings) || 1,
        min_experience_years: Number(form.min_experience_years) || 0,
        salary_min: form.salary_min === "" ? undefined : Number(form.salary_min),
        salary_max: form.salary_max === "" ? undefined : Number(form.salary_max),
        required_skills: form.required_skills.split(",").map((s) => s.trim()).filter(Boolean),
        preferred_skills: form.preferred_skills.split(",").map((s) => s.trim()).filter(Boolean),
      };
      if (editing) {
        await db.entities.JobOpening.update(editing.id, payload);
        await logAudit({ action: "Job opening updated", entity: "JobOpening", entity_id: editing.id, summary: `${form.title} updated` });
      } else {
        const created = await db.entities.JobOpening.create(payload);
        await logAudit({ action: "Job opening created", entity: "JobOpening", entity_id: created.id, summary: `${form.title} opened` });
      }
      setFormOpen(false);
      await Promise.all([load(), options.reload()]);
    } catch (err) {
      setError(err?.message || "Could not save the job opening.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    await db.entities.JobOpening.delete(confirm.id);
    await logAudit({ action: "Job opening deleted", entity: "JobOpening", entity_id: confirm.id, summary: `${confirm.title} deleted` });
    setConfirm(null);
    await Promise.all([load(), options.reload()]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Talent"
        title="Job Openings"
        description="Requisitions with the skills and experience used by resume matching."
        meta={<span>{rows.filter((r) => r.status === "Open").length} open · {rows.length} total</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Create job opening
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Role", "Department", "Type", "Openings", "Applicants", "Compensation", "Status", "Closes", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const applicants = applications.filter((app) => app.job_opening === row.id).length;
                const department = options.departments.find((d) => d.id === row.department);
                return (
                  <TableRow key={row.id} className="hover:bg-secondary/40">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <Briefcase className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-semibold">{row.title}</p>
                          {row.code && <p className="num text-[10.5px] text-muted-foreground">{row.code}</p>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-[12px]">{department?.name || "—"}</TableCell>
                    <TableCell className="text-[12px]">{row.employment_type}</TableCell>
                    <TableCell className="num text-[12px]">{row.openings || 1}</TableCell>
                    <TableCell className="num text-[12px]">{applicants}</TableCell>
                    <TableCell className="num text-[11px]">
                      {row.salary_min || row.salary_max
                        ? `${row.salary_min ? money(row.salary_min) : "—"} – ${row.salary_max ? money(row.salary_max) : "—"}`
                        : "—"}
                    </TableCell>
                    <TableCell><StatusPill status={row.status} /></TableCell>
                    <TableCell className="num text-[11px]">{formatDate(row.closing_date)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit job opening" onClick={() => openEdit(row)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete job opening" onClick={() => setConfirm(row)}>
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
              icon={Briefcase}
              title="No job openings yet"
              description="Create a requisition to start collecting applications and scoring resumes against it."
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Create job opening</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit job opening" : "Create job opening"}</DialogTitle>
            <DialogDescription>Required and preferred skills drive the deterministic resume match score.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Job title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Senior Backend Engineer" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Code</Label>
              <Input value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} className="num" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Openings</Label>
              <Input type="number" value={form.openings} onChange={(e) => setForm({ ...form, openings: e.target.value })} />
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
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Employment type</Label>
              <Select value={form.employment_type} onValueChange={(v) => setForm({ ...form, employment_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Full-time", "Part-time", "Contract", "Intern", "Consultant"].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Minimum experience (years)</Label>
              <Input type="number" value={form.min_experience_years} onChange={(e) => setForm({ ...form, min_experience_years: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Draft", "Open", "On Hold", "Closed"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Salary min</Label>
              <Input type="number" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Salary max</Label>
              <Input type="number" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Posted date</Label>
              <Input type="date" value={form.posted_date || ""} onChange={(e) => setForm({ ...form, posted_date: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Closing date</Label>
              <Input type="date" value={form.closing_date || ""} onChange={(e) => setForm({ ...form, closing_date: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Required skills (comma separated)</Label>
              <Input value={form.required_skills} onChange={(e) => setForm({ ...form, required_skills: e.target.value })} placeholder="Node.js, PostgreSQL, AWS" />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Preferred skills (comma separated)</Label>
              <Input value={form.preferred_skills} onChange={(e) => setForm({ ...form, preferred_skills: e.target.value })} placeholder="Kubernetes, Terraform" />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Description</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Responsibilities</Label>
              <Textarea rows={3} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create opening"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete job opening"
        description={`${confirm?.title} will be removed. Applications already linked to it keep their history.`}
        confirmLabel="Delete opening"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}