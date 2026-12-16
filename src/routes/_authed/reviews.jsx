import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ClipboardCheck, Plus, Trash2 } from "lucide-react";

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
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, formatDate } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/reviews")({
  ssr: false,
  head: () => ({ meta: [{ title: "Performance Reviews · AASU" }] }),
  component: ReviewsPage,
});

const EMPTY = {
  employee: "",
  cycle: "",
  review_type: "Manager Review",
  overall_rating: 3,
  strengths: "",
  improvements: "",
  comments: "",
  status: "Draft",
  kpis: [{ kpi: "", score: 3, weight: 100 }],
};

function ReviewsPage() {
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const result = await db.entities.PerformanceReview.list("-created_date", 300);
    setRows(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setError("");
    if (!form.employee) {
      setError("Select an employee.");
      return;
    }
    const rating = Number(form.overall_rating);
    if (rating < 1 || rating > 5) {
      setError("Overall rating must be between 1 and 5.");
      return;
    }
    const employee = options.employees.find((e) => e.id === form.employee);
    const cycle = options.cycles.find((c) => c.id === form.cycle);
    setSaving(true);
    try {
      await db.entities.PerformanceReview.create({
        employee: form.employee,
        employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
        cycle: form.cycle,
        cycle_name: cycle?.name || "",
        review_type: form.review_type,
        overall_rating: rating,
        kpi_scores: form.kpis.filter((kpi) => kpi.kpi).map((kpi) => ({ kpi: kpi.kpi, score: Number(kpi.score) || 0, weight: Number(kpi.weight) || 0 })),
        strengths: form.strengths,
        improvements: form.improvements,
        comments: form.comments,
        status: form.status,
        submitted_at: form.status === "Submitted" ? new Date().toISOString() : undefined,
      });
      await logAudit({
        action: "Performance review created",
        entity: "PerformanceReview",
        summary: `${employee?.first_name} ${employee?.last_name} · ${form.review_type}`,
      });
      setFormOpen(false);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setError(err?.message || "Could not save the review.");
    } finally {
      setSaving(false);
    }
  };

  const submit = async (row) => {
    await db.entities.PerformanceReview.update(row.id, { status: "Submitted", submitted_at: new Date().toISOString() });
    await logAudit({ action: "Review submitted", entity: "PerformanceReview", entity_id: row.id, summary: `${row.employee_name} · ${row.review_type}` });
    await load();
  };

  const remove = async () => {
    await db.entities.PerformanceReview.delete(confirm.id);
    await logAudit({ action: "Review deleted", entity: "PerformanceReview", entity_id: confirm.id, summary: `${confirm.employee_name}` });
    setConfirm(null);
    await load();
  };

  const table = (data) =>
    data.length ? (
      <Table>
        <TableHeader>
          <TableRow className="bg-secondary/50 hover:bg-secondary/50">
            {["Employee", "Type", "Cycle", "Rating", "KPIs", "Status", "Submitted", ""].map((h) => (
              <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row) => (
            <TableRow key={row.id} className="hover:bg-secondary/40">
              <TableCell className="text-[12.5px] font-medium">{row.employee_name || "—"}</TableCell>
              <TableCell className="text-[12px]">{row.review_type}</TableCell>
              <TableCell className="text-[11.5px]">{row.cycle_name || "—"}</TableCell>
              <TableCell className="num text-[12px] font-semibold">{row.overall_rating ?? "—"}/5</TableCell>
              <TableCell className="num text-[12px]">{(row.kpi_scores || []).length}</TableCell>
              <TableCell><StatusPill status={row.status} /></TableCell>
              <TableCell className="num text-[11px]">{formatDate(row.submitted_at)}</TableCell>
              <TableCell>
                <div className="flex justify-end gap-1">
                  {row.status === "Draft" && (
                    <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => submit(row)}>Submit</Button>
                  )}
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete review" onClick={() => setConfirm(row)}>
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
        <EmptyState compact icon={ClipboardCheck} title="No reviews in this view" description="Create a review to record self-assessments, manager feedback and KPI scores." />
      </div>
    );

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Performance"
        title="Performance Reviews"
        description="Self-assessments, manager feedback, KPI scores and appraisal history."
        meta={<span>{rows.length} reviews · {rows.filter((row) => row.status === "Submitted").length} submitted</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setForm(EMPTY); setError(""); setFormOpen(true); }}>
            <Plus className="h-3.5 w-3.5" /> Create review
          </Button>
        }
      />

      <Tabs defaultValue="all">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-transparent p-0">
          {[
            ["all", "All reviews"],
            ["self", "Self-Assessments"],
            ["manager", "Manager Feedback"],
            ["kpi", "KPI Scores"],
            ["history", "Appraisal History"],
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

        <TabsContent value="all" className="mt-4">
          <SectionCard bodyClassName="p-0">{table(rows)}</SectionCard>
        </TabsContent>
        <TabsContent value="self" className="mt-4">
          <SectionCard title="Self-assessments" bodyClassName="p-0">{table(rows.filter((row) => row.review_type === "Self-Assessment"))}</SectionCard>
        </TabsContent>
        <TabsContent value="manager" className="mt-4">
          <SectionCard title="Manager feedback" bodyClassName="p-0">{table(rows.filter((row) => row.review_type === "Manager Review"))}</SectionCard>
        </TabsContent>
        <TabsContent value="kpi" className="mt-4">
          <SectionCard title="KPI scores" description="Per-review KPI breakdown" bodyClassName="p-0">
            {rows.filter((row) => (row.kpi_scores || []).length).length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Employee", "KPI", "Score", "Weight"].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.flatMap((row) =>
                    (row.kpi_scores || []).map((kpi, index) => (
                      <TableRow key={`${row.id}-${index}`}>
                        <TableCell className="text-[12px] font-medium">{row.employee_name}</TableCell>
                        <TableCell className="text-[12px]">{kpi.kpi}</TableCell>
                        <TableCell className="num text-[12px]">{kpi.score}/5</TableCell>
                        <TableCell className="num text-[12px]">{kpi.weight}%</TableCell>
                      </TableRow>
                    )),
                  )}
                </TableBody>
              </Table>
            ) : (
              <div className="p-4"><EmptyState compact icon={ClipboardCheck} title="No KPI scores recorded" description="Add KPI scores when creating a review." /></div>
            )}
          </SectionCard>
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <SectionCard title="Appraisal history" description="Submitted and acknowledged reviews" bodyClassName="p-0">
            {table(rows.filter((row) => row.status !== "Draft"))}
          </SectionCard>
        </TabsContent>
      </Tabs>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create review</DialogTitle>
            <DialogDescription>Record a self-assessment, manager review or peer review.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Review type</Label>
              <Select value={form.review_type} onValueChange={(v) => setForm({ ...form, review_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Self-Assessment", "Manager Review", "Peer Review"].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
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
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Overall rating (1–5)</Label>
              <Input type="number" min="1" max="5" value={form.overall_rating} onChange={(e) => setForm({ ...form, overall_rating: e.target.value })} />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-2 flex items-center justify-between">
                <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">KPI scores</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 text-[11px]"
                  onClick={() => setForm({ ...form, kpis: [...form.kpis, { kpi: "", score: 3, weight: 0 }] })}
                >
                  <Plus className="h-3 w-3" /> Add KPI
                </Button>
              </div>
              <div className="space-y-2">
                {form.kpis.map((kpi, index) => (
                  <div key={index} className="grid grid-cols-[1fr_70px_70px_28px] gap-2">
                    <Input
                      placeholder="KPI name"
                      value={kpi.kpi}
                      onChange={(e) => setForm({ ...form, kpis: form.kpis.map((row, i) => (i === index ? { ...row, kpi: e.target.value } : row)) })}
                    />
                    <Input
                      type="number"
                      min="1"
                      max="5"
                      value={kpi.score}
                      onChange={(e) => setForm({ ...form, kpis: form.kpis.map((row, i) => (i === index ? { ...row, score: e.target.value } : row)) })}
                    />
                    <Input
                      type="number"
                      value={kpi.weight}
                      onChange={(e) => setForm({ ...form, kpis: form.kpis.map((row, i) => (i === index ? { ...row, weight: e.target.value } : row)) })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-7"
                      aria-label="Remove KPI"
                      onClick={() => setForm({ ...form, kpis: form.kpis.filter((_, i) => i !== index) })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Strengths</Label>
              <Textarea rows={2} value={form.strengths} onChange={(e) => setForm({ ...form, strengths: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Areas to improve</Label>
              <Textarea rows={2} value={form.improvements} onChange={(e) => setForm({ ...form, improvements: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Draft", "Submitted", "Acknowledged"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Create review"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete review"
        description={`The ${confirm?.review_type} for ${confirm?.employee_name} will be removed.`}
        confirmLabel="Delete review"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}