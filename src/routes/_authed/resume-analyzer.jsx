import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Download,
  Eye,
  FileSearch,
  Loader2,
  ScanSearch,
  Sparkles,
  Trash2,
  UploadCloud,
  UserPlus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import AnalysisPanel from "@/components/resume/AnalysisPanel";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, formatDate } from "@/lib/format";
import { hashFile, inspectFile, MAX_FILE_MB, openPrivateFile, uploadPrivate } from "@/lib/files";
import { analyzeResume } from "@/lib/server-fns";
import { logAudit } from "@/lib/audit";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/resume-analyzer")({
  ssr: false,
  head: () => ({ meta: [{ title: "Resume Analyzer · AASU" }] }),
  component: ResumeAnalyzerPage,
});

function ResumeAnalyzerPage() {
  const options = useOrgOptions();
  const analyze = analyzeResume;
  const inputRef = useRef(null);
  const [resumes, setResumes] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [jobByResume, setJobByResume] = useState({});
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analysingId, setAnalysingId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [openAnalysis, setOpenAnalysis] = useState(null);

  const load = useCallback(async () => {
    const [resumeRows, analysisRows] = await Promise.all([
      db.entities.ResumeDocument.list("-created_date", 200),
      db.entities.ResumeAnalysis.list("-created_date", 300),
    ]);
    setResumes(asList(resumeRows));
    setAnalyses(asList(analysisRows));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const analysisFor = (resumeId) => analyses.find((row) => row.resume === resumeId);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(true);
    const notes = [];
    try {
      for (const file of files) {
        const check = await inspectFile(file, ["pdf", "docx", "doc"]);
        if (!check.ok) {
          notes.push(check.error);
          continue;
        }
        const hash = await hashFile(file);
        if (resumes.some((row) => row.content_hash === hash)) {
          notes.push(`${file.name} is already uploaded (duplicate detected).`);
          continue;
        }
        const fileUri = await uploadPrivate(file);
        await db.entities.ResumeDocument.create({
          file_name: file.name,
          file_uri: fileUri,
          file_size: file.size,
          mime_type: check.mime,
          content_hash: hash,
          status: "Uploaded",
          uploaded_at: new Date().toISOString(),
        });
        await logAudit({ action: "Resume uploaded", entity: "ResumeDocument", summary: file.name });
        notes.push(`${file.name} uploaded securely.`);
      }
    } finally {
      setUploading(false);
      setMessages(notes);
      await load();
    }
  };

  const runAnalysis = async (resume) => {
    setAnalysingId(resume.id);
    setMessages([]);
    try {
      await analyze({ data: { resume_id: resume.id, job_opening_id: jobByResume[resume.id] || null } });
      await load();
      setMessages([`Analysis completed for ${resume.file_name}.`]);
      await logAudit({ action: "Resume analysis", entity: "ResumeDocument", entity_id: resume.id, summary: resume.file_name });
    } catch (error) {
      setMessages([`Analysis failed: ${error?.message || "the AI provider could not be reached."}`]);
    } finally {
      setAnalysingId(null);
    }
  };

  const createCandidate = async (analysis) => {
    const resume = resumes.find((row) => row.id === analysis.resume);
    const extracted = analysis.extracted || {};
    const candidate = await db.entities.Candidate.create({
      full_name: analysis.candidate_name || extracted.name || resume?.file_name || "Candidate",
      email: extracted.email || "",
      phone: extracted.phone || "",
      location: extracted.location || "",
      total_experience_years: Number(extracted.total_experience_years) || 0,
      skills: (extracted.technical_skills || []).slice(0, 40),
      source: "Direct",
    });
    if (analysis.job_opening) {
      const job = options.jobOpenings.find((j) => j.id === analysis.job_opening);
      await db.entities.Application.create({
        candidate: candidate.id,
        candidate_name: candidate.full_name,
        candidate_email: candidate.email,
        job_opening: analysis.job_opening,
        job_title: job?.title || "",
        stage: "Resume Analysis",
        applied_date: new Date().toISOString().slice(0, 10),
        match_score: analysis.match_score,
        stage_updated_at: new Date().toISOString(),
      });
    }
    if (resume) await db.entities.ResumeDocument.update(resume.id, { candidate: candidate.id });
    await logAudit({ action: "Candidate created from resume", entity: "Candidate", entity_id: candidate.id, summary: candidate.full_name });
    setOpenAnalysis(null);
    await load();
  };

  const removeResume = async (resume) => {
    await db.entities.ResumeDocument.delete(resume.id);
    await logAudit({ action: "Resume deleted", entity: "ResumeDocument", entity_id: resume.id, summary: resume.file_name });
    await load();
  };

  const analysed = useMemo(() => resumes.filter((resume) => analysisFor(resume.id)).length, [resumes, analyses]);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Talent"
        title="Resume Analyzer"
        description="Upload resumes to private storage, extract structured detail and score them against a job description."
        meta={<span>{resumes.length} resumes · {analysed} analysed</span>}
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          handleFiles(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-border bg-card",
        )}
      >
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <UploadCloud className="h-5 w-5" />}
        </span>
        <p className="font-heading text-sm font-semibold">Drag and drop resumes here</p>
        <p className="mt-1 max-w-md text-[11.5px] leading-relaxed text-muted-foreground">
          PDF, DOC or DOCX up to {MAX_FILE_MB} MB each. Files are stored privately (no public link), content-validated and de-duplicated.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => inputRef.current?.click()} disabled={uploading}>
            <UploadCloud className="h-3.5 w-3.5" /> Select files
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx"
            className="hidden"
            onChange={(event) => {
              handleFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </div>
      </div>

      {messages.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-border bg-card px-3 py-2">
          {messages.map((message, index) => (
            <li key={index} className="text-[11.5px] text-muted-foreground">{message}</li>
          ))}
        </ul>
      )}

      <SectionCard title="Uploaded resumes" description="Analyse against a job opening or standalone" icon={FileSearch} bodyClassName="p-0">
        {resumes.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["File", "Uploaded", "Job description", "Status", "Match", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {resumes.map((resume) => {
                const analysis = analysisFor(resume.id);
                return (
                  <TableRow key={resume.id} className="hover:bg-secondary/40">
                    <TableCell>
                      <p className="max-w-[220px] truncate text-[12.5px] font-medium">{resume.candidate_name || resume.file_name}</p>
                      <p className="max-w-[220px] truncate text-[10.5px] text-muted-foreground">{resume.file_name}</p>
                    </TableCell>
                    <TableCell className="num text-[11px]">{formatDate(resume.uploaded_at || resume.created_date)}</TableCell>
                    <TableCell>
                      <Select
                        value={jobByResume[resume.id] || resume.job_opening || "none"}
                        onValueChange={(value) => setJobByResume((prev) => ({ ...prev, [resume.id]: value === "none" ? "" : value }))}
                      >
                        <SelectTrigger className="h-8 w-[190px] text-[11.5px]">
                          <SelectValue placeholder="No job selected" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No job (standalone)</SelectItem>
                          {options.jobOpenings.map((job) => (
                            <SelectItem key={job.id} value={job.id}>{job.title}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell><StatusPill status={resume.status} /></TableCell>
                    <TableCell className="num text-[12px] font-semibold">{analysis?.match_score ?? "—"}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 text-[11px]"
                          disabled={analysingId === resume.id}
                          onClick={() => runAnalysis(resume)}
                        >
                          {analysingId === resume.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                          {analysis ? "Re-analyse" : "Analyse"}
                        </Button>
                        {analysis && (
                          <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="View analysis" onClick={() => setOpenAnalysis(analysis)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Preview resume" onClick={() => openPrivateFile(resume.file_uri)}>
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete resume" onClick={() => removeResume(resume)}>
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
              icon={ScanSearch}
              title="No resumes uploaded"
              description="Drop a resume above to extract candidate details, skills and a job-match score."
            />
          </div>
        )}
      </SectionCard>

      <Dialog open={!!openAnalysis} onOpenChange={(value) => !value && setOpenAnalysis(null)}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Resume analysis</DialogTitle>
            <DialogDescription>
              Generated from the uploaded document. Human review is required before any decision.
            </DialogDescription>
          </DialogHeader>
          <AnalysisPanel
            analysis={openAnalysis}
            jobTitle={options.jobOpenings.find((job) => job.id === openAnalysis?.job_opening)?.title}
          />
          {openAnalysis && !resumes.find((resume) => resume.id === openAnalysis.resume)?.candidate && (
            <Button className="gap-1.5" onClick={() => createCandidate(openAnalysis)}>
              <UserPlus className="h-3.5 w-3.5" /> Create candidate record
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}