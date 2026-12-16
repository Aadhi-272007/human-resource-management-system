import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, ClipboardCheck, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import { asList, formatDateTime } from "@/lib/format";
import { logAudit, pushNotification } from "@/lib/audit";

export const Route = createFileRoute("/_authed/interviews")({
  ssr: false,
  head: () => ({ meta: [{ title: "Interviews · AASU" }] }),
  component: InterviewsPage,
});

const EMPTY = {
  application: "",
  round: "Technical Round 1",
  scheduled_at: "",
  duration_minutes: 45,
  mode: "Video",
  meeting_link: "",
  interviewers: "",
};

function InterviewsPage() {
  const [interviews, setInterviews] = useState([]);
  const [applications, setApplications] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedbackFor, setFeedbackFor] = useState(null);
  const [feedback, setFeedback] = useState({ rating: 3, recommendation: "Hire", feedback: "" });

  const load = useCallback(async () => {
    const [interviewRows, appRows] = await Promise.all([
      db.entities.Interview.list("scheduled_at", 300),
      db.entities.Application.list("-created_date", 500),
    ]);
    setInterviews(asList(interviewRows));
    setApplications(asList(appRows));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const schedule = async () => {
    setError("");
    if (!form.application || !form.scheduled_at) {
      setError("Select an application and a date/time.");
      return;
    }
    const application = applications.find((app) => app.id === form.application);
    setSaving(true);
    try {
      await db.entities.Interview.create({
        application: form.application,
        candidate: application?.candidate || "",
        candidate_name: application?.candidate_name || "",
        job_opening: application?.job_opening || "",
        job_title: application?.job_title || "",
        round: form.round,
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        duration_minutes: Number(form.duration_minutes) || 45,
        mode: form.mode,
        meeting_link: form.meeting_link,
        interviewers: form.interviewers.split(",").map((s) => s.trim()).filter(Boolean),
        status: "Scheduled",
      });
      await pushNotification({
        title: "Interview scheduled",
        message: `${application?.candidate_name} · ${form.round} on ${formatDateTime(new Date(form.scheduled_at).toISOString())}.`,
        type: "Interview",
        link: "/interviews",
      });
      await logAudit({
        action: "Interview scheduled",
        entity: "Interview",
        summary: `${application?.candidate_name} · ${form.round}`,
      });
      setFormOpen(false);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setError(err?.message || "Could not schedule the interview.");
    } finally {
      setSaving(false);
    }
  };

  const submitFeedback = async () => {
    await db.entities.Interview.update(feedbackFor.id, {
      status: "Completed",
      rating: Number(feedback.rating),
      recommendation: feedback.recommendation,
      feedback: feedback.feedback,
    });
    await logAudit({
      action: "Interview feedback recorded",
      entity: "Interview",
      entity_id: feedbackFor.id,
      summary: `${feedbackFor.candidate_name} · ${feedback.recommendation}`,
    });
    setFeedbackFor(null);
    setFeedback({ rating: 3, recommendation: "Hire", feedback: "" });
    await load();
  };

  const upcoming = interviews.filter((row) => row.status === "Scheduled");
  const past = interviews.filter((row) => row.status !== "Scheduled");

  const table = (rows, withFeedback) => (
    <Table>
      <TableHeader>
        <TableRow className="bg-secondary/50 hover:bg-secondary/50">
          {["Candidate", "Role", "Round", "When", "Mode", "Interviewers", "Status", "Rating", ""].map((h) => (
            <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} className="hover:bg-secondary/40">
            <TableCell className="text-[12.5px] font-medium">{row.candidate_name || "—"}</TableCell>
            <TableCell className="text-[12px]">{row.job_title || "—"}</TableCell>
            <TableCell className="text-[12px]">{row.round}</TableCell>
            <TableCell className="num text-[11px]">{formatDateTime(row.scheduled_at)}</TableCell>
            <TableCell className="text-[12px]">{row.mode}</TableCell>
            <TableCell className="max-w-[160px] truncate text-[11.5px] text-muted-foreground">{(row.interviewers || []).join(", ") || "—"}</TableCell>
            <TableCell><StatusPill status={row.status} /></TableCell>
            <TableCell className="num text-[12px]">{row.rating ? `${row.rating}/5` : "—"}</TableCell>
            <TableCell>
              {withFeedback && (
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 text-[11px]"
                    onClick={() => {
                      setFeedbackFor(row);
                      setFeedback({ rating: row.rating || 3, recommendation: row.recommendation || "Hire", feedback: row.feedback || "" });
                    }}
                  >
                    <ClipboardCheck className="h-3 w-3" /> Feedback
                  </Button>
                </div>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Talent"
        title="Interviews"
        description="Schedule rounds, capture structured feedback and keep decisions with people, never automation."
        meta={<span>{upcoming.length} upcoming · {past.length} completed</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setError(""); setFormOpen(true); }}>
            <Plus className="h-3.5 w-3.5" /> Schedule interview
          </Button>
        }
      />

      <SectionCard title="Upcoming interviews" icon={CalendarClock} bodyClassName="p-0">
        {upcoming.length ? (
          table(upcoming, true)
        ) : (
          <div className="p-4">
            <EmptyState
              compact
              icon={CalendarClock}
              title="No interviews scheduled"
              description="Schedule a round from an existing application."
              action={<Button size="sm" className="gap-1.5" onClick={() => setFormOpen(true)}><Plus className="h-3.5 w-3.5" /> Schedule interview</Button>}
            />
          </div>
        )}
      </SectionCard>

      <SectionCard title="Interview history" description="Completed, cancelled and no-show rounds" bodyClassName="p-0">
        {past.length ? (
          table(past, true)
        ) : (
          <div className="p-4">
            <EmptyState compact icon={ClipboardCheck} title="No past interviews" description="Completed rounds and their feedback appear here." />
          </div>
        )}
      </SectionCard>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule interview</DialogTitle>
            <DialogDescription>The candidate and role come from the selected application.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Application</Label>
              <Select value={form.application || "none"} onValueChange={(v) => setForm({ ...form, application: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select candidate application" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select application</SelectItem>
                  {applications.map((app) => (
                    <SelectItem key={app.id} value={app.id}>{app.candidate_name} · {app.job_title || "No role"}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Round</Label>
              <Input value={form.round} onChange={(e) => setForm({ ...form, round: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Date & time</Label>
              <Input type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Duration (minutes)</Label>
              <Input type="number" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Mode</Label>
              <Select value={form.mode} onValueChange={(v) => setForm({ ...form, mode: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Video", "Phone", "In-person"].map((m) => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Meeting link or location</Label>
              <Input value={form.meeting_link} onChange={(e) => setForm({ ...form, meeting_link: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Interviewers (comma separated)</Label>
              <Input value={form.interviewers} onChange={(e) => setForm({ ...form, interviewers: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={schedule} disabled={saving}>{saving ? "Scheduling…" : "Schedule interview"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!feedbackFor} onOpenChange={(value) => !value && setFeedbackFor(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Interview feedback</DialogTitle>
            <DialogDescription>
              {feedbackFor?.candidate_name} · {feedbackFor?.round}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Rating (1–5)</Label>
              <Input type="number" min="1" max="5" value={feedback.rating} onChange={(e) => setFeedback({ ...feedback, rating: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Recommendation</Label>
              <Select value={feedback.recommendation} onValueChange={(v) => setFeedback({ ...feedback, recommendation: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Strong Hire", "Hire", "Neutral", "No Hire"].map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Feedback</Label>
              <Textarea rows={4} value={feedback.feedback} onChange={(e) => setFeedback({ ...feedback, feedback: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFeedbackFor(null)}>Cancel</Button>
            <Button onClick={submitFeedback}>Save feedback</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}