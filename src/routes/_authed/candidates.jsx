import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Eye, Pencil, Plus, Search, Trash2, UsersRound } from "lucide-react";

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
import { asList, isEmail, isPhone, todayISO } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/candidates")({
  ssr: false,
  head: () => ({ meta: [{ title: "Candidates · AASU" }] }),
  component: CandidatesPage,
});

const EMPTY = {
  full_name: "",
  email: "",
  phone: "",
  location: "",
  current_company: "",
  current_title: "",
  total_experience_years: 0,
  skills: "",
  source: "Direct",
  linkedin_url: "",
  notes: "",
  job_opening: "",
};

function CandidatesPage() {
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [applications, setApplications] = useState([]);
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const [candidateRows, appRows] = await Promise.all([
      db.entities.Candidate.list("-created_date", 300),
      db.entities.Application.list("-created_date", 500),
    ]);
    setRows(asList(candidateRows));
    setApplications(asList(appRows));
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
    setForm({ ...EMPTY, ...row, skills: (row.skills || []).join(", "), job_opening: "" });
    setError("");
    setFormOpen(true);
  };

  const save = async () => {
    setError("");
    if (!form.full_name.trim() || !isEmail(form.email)) {
      setError("A full name and valid email address are required.");
      return;
    }
    if (form.phone && !isPhone(form.phone)) {
      setError("Enter a valid phone number.");
      return;
    }
    if (rows.some((row) => row.id !== editing?.id && String(row.email).toLowerCase() === form.email.toLowerCase())) {
      setError("A candidate with this email already exists.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        email: form.email.trim().toLowerCase(),
        total_experience_years: Number(form.total_experience_years) || 0,
        skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
      };
      delete payload.job_opening;
      if (editing) {
        await db.entities.Candidate.update(editing.id, payload);
        await logAudit({ action: "Candidate updated", entity: "Candidate", entity_id: editing.id, summary: payload.full_name });
      } else {
        const created = await db.entities.Candidate.create(payload);
        if (form.job_opening) {
          const job = options.jobOpenings.find((j) => j.id === form.job_opening);
          await db.entities.Application.create({
            candidate: created.id,
            candidate_name: payload.full_name,
            candidate_email: payload.email,
            job_opening: form.job_opening,
            job_title: job?.title || "",
            stage: "Applied",
            applied_date: todayISO(),
            stage_updated_at: new Date().toISOString(),
          });
        }
        await logAudit({ action: "Candidate created", entity: "Candidate", entity_id: created.id, summary: payload.full_name });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err?.message || "Could not save the candidate.");
    } finally {
      setSaving(false);
    }
  };

  const addApplication = async (candidateId, jobId) => {
    const candidate = rows.find((row) => row.id === candidateId);
    const job = options.jobOpenings.find((j) => j.id === jobId);
    if (!candidate || !job) return;
    if (applications.some((app) => app.candidate === candidateId && app.job_opening === jobId)) {
      setError("This candidate already has an application for that role.");
      return;
    }
    await db.entities.Application.create({
      candidate: candidateId,
      candidate_name: candidate.full_name,
      candidate_email: candidate.email,
      job_opening: jobId,
      job_title: job.title,
      stage: "Applied",
      applied_date: todayISO(),
      stage_updated_at: new Date().toISOString(),
    });
    await logAudit({ action: "Application created", entity: "Application", summary: `${candidate.full_name} → ${job.title}` });
    await load();
  };

  const updateStage = async (application, stage) => {
    await db.entities.Application.update(application.id, { stage, stage_updated_at: new Date().toISOString() });
    await logAudit({ action: "Application stage changed", entity: "Application", entity_id: application.id, summary: `${application.candidate_name} → ${stage}` });
    await load();
  };

  const remove = async () => {
    await db.entities.Candidate.delete(confirm.id);
    await logAudit({ action: "Candidate deleted", entity: "Candidate", entity_id: confirm.id, summary: confirm.full_name });
    setConfirm(null);
    await load();
  };

  const filtered = rows.filter((row) => {
    const term = query.trim().toLowerCase();
    return (
      !term ||
      String(row.full_name).toLowerCase().includes(term) ||
      String(row.email).toLowerCase().includes(term) ||
      String(row.current_company || "").toLowerCase().includes(term)
    );
  });

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Talent"
        title="Candidates"
        description="Candidate profiles with their applications and current pipeline stage."
        meta={<span>{rows.length} candidates · {applications.length} applications</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Add candidate
          </Button>
        }
      />

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email or company" className="h-9 bg-card pl-8 text-[12.5px]" />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {filtered.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Candidate", "Current role", "Experience", "Source", "Applications", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => {
                const apps = applications.filter((app) => app.candidate === row.id);
                return (
                  <TableRow key={row.id} className="hover:bg-secondary/40">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-[10.5px] font-bold text-primary">
                          {row.full_name?.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-semibold">{row.full_name}</p>
                          <p className="truncate text-[10.5px] text-muted-foreground">{row.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-[12px]">
                      {row.current_title || "—"}
                      {row.current_company && <span className="block text-[10.5px] text-muted-foreground">{row.current_company}</span>}
                    </TableCell>
                    <TableCell className="num text-[12px]">{row.total_experience_years || 0} yrs</TableCell>
                    <TableCell className="text-[12px]">{row.source || "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {apps.length ? (
                          apps.map((app) => (
                            <span key={app.id} className="inline-flex items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5 text-[10.5px]">
                              {app.job_title}
                              <StatusPill status={app.stage} dot={false} className="px-1 py-0 text-[9.5px]" />
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] text-muted-foreground">No applications</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="View candidate" onClick={() => setViewing(row)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit candidate" onClick={() => openEdit(row)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete candidate" onClick={() => setConfirm(row)}>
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
              icon={UsersRound}
              title={rows.length ? "No candidates match your search" : "No candidates yet"}
              description={rows.length ? "Try a different name, email or company." : "Add a candidate or upload a resume to create one automatically."}
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Add candidate</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit candidate" : "Add candidate"}</DialogTitle>
            <DialogDescription>Only real candidates you are considering should be recorded.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Full name</Label>
              <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Email</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Location</Label>
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Experience (years)</Label>
              <Input type="number" value={form.total_experience_years} onChange={(e) => setForm({ ...form, total_experience_years: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Current company</Label>
              <Input value={form.current_company} onChange={(e) => setForm({ ...form, current_company: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Current title</Label>
              <Input value={form.current_title} onChange={(e) => setForm({ ...form, current_title: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Source</Label>
              <Select value={form.source} onValueChange={(v) => setForm({ ...form, source: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Direct", "Referral", "Job Board", "Agency", "Campus", "Other"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">LinkedIn</Label>
              <Input value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Skills (comma separated)</Label>
              <Input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
            </div>
            {!editing && (
              <div className="sm:col-span-2">
                <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Apply to job opening (optional)</Label>
                <Select value={form.job_opening || "none"} onValueChange={(v) => setForm({ ...form, job_opening: v === "none" ? "" : v })}>
                  <SelectTrigger><SelectValue placeholder="No application yet" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No application yet</SelectItem>
                    {options.jobOpenings.map((job) => (
                      <SelectItem key={job.id} value={job.id}>{job.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Notes</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add candidate"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewing} onOpenChange={(value) => !value && setViewing(null)}>
        <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewing?.full_name}</DialogTitle>
            <DialogDescription>{viewing?.email} · {viewing?.total_experience_years || 0} years experience</DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-[12px]">
                <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Phone</span>{viewing.phone || "—"}</div>
                <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Location</span>{viewing.location || "—"}</div>
                <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Current company</span>{viewing.current_company || "—"}</div>
                <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Current title</span>{viewing.current_title || "—"}</div>
              </div>

              {viewing.skills?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {viewing.skills.map((skill) => (
                    <span key={skill} className="rounded-md bg-secondary px-1.5 py-0.5 text-[10.5px]">{skill}</span>
                  ))}
                </div>
              ) : null}

              <div>
                <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Applications</p>
                {applications.filter((app) => app.candidate === viewing.id).length ? (
                  <ul className="space-y-2">
                    {applications.filter((app) => app.candidate === viewing.id).map((app) => (
                      <li key={app.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                        <div>
                          <p className="text-[12px] font-medium">{app.job_title}</p>
                          <p className="text-[10.5px] text-muted-foreground">Match score: {app.match_score ?? "—"}</p>
                        </div>
                        <Select value={app.stage} onValueChange={(value) => updateStage(app, value)}>
                          <SelectTrigger className="h-7 w-[150px] text-[11px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["Applied", "Resume Analysis", "Screening", "Shortlisted", "Interview", "Selected", "Offered", "Hired", "Rejected"].map((stage) => (
                              <SelectItem key={stage} value={stage}>{stage}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11.5px] text-muted-foreground">No applications yet.</p>
                )}
                <div className="mt-3 flex items-center gap-2">
                  <Select value="none" onValueChange={(value) => value !== "none" && addApplication(viewing.id, value)}>
                    <SelectTrigger className="h-8 w-[220px] text-[11.5px]"><SelectValue placeholder="Add to a job opening" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Add to a job opening</SelectItem>
                      {options.jobOpenings.map((job) => (
                        <SelectItem key={job.id} value={job.id}>{job.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {error && <p className="mt-2 text-[11px] font-medium text-danger">{error}</p>}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete candidate"
        description={`${confirm?.full_name} and their applications will be removed. This cannot be undone.`}
        confirmLabel="Delete candidate"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}