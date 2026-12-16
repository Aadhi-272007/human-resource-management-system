import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { GitCompare, ScanSearch } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/candidate-comparison")({
  ssr: false,
  head: () => ({ meta: [{ title: "Candidate Comparison · AASU" }] }),
  component: CandidateComparisonPage,
});

function CandidateComparisonPage() {
  const options = useOrgOptions();
  const [analyses, setAnalyses] = useState([]);
  const [jobId, setJobId] = useState("all");
  const [selected, setSelected] = useState([]);

  const load = useCallback(async () => {
    const result = await db.entities.ResumeAnalysis.list("-created_date", 300);
    setAnalyses(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pool = useMemo(
    () => analyses.filter((row) => (jobId === "all" ? true : row.job_opening === jobId)),
    [analyses, jobId],
  );

  const chosen = pool.filter((row) => selected.includes(row.id));

  const toggle = (id) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((value) => value !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const rows = [
    { label: "Role match score", render: (row) => <span className="num font-semibold">{row.match_score ?? "—"}</span> },
    { label: "Experience (years)", render: (row) => <span className="num">{row.extracted?.total_experience_years || 0}</span> },
    { label: "Required skills matched", render: (row) => <span className="num">{(row.score_breakdown?.required_skills?.matched || []).length}</span> },
    { label: "Required skills missing", render: (row) => <span className="num text-danger">{(row.score_breakdown?.required_skills?.missing || []).length}</span> },
    { label: "Projects evidenced", render: (row) => <span className="num">{row.extracted?.projects?.length || 0}</span> },
    { label: "Certifications", render: (row) => <span className="num">{row.extracted?.certifications?.length || 0}</span> },
    {
      label: "Matched skills",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.score_breakdown?.required_skills?.matched || []).slice(0, 6).map((skill) => (
            <span key={skill} className="rounded bg-success/10 px-1.5 py-0.5 text-[10px] text-success">{skill}</span>
          ))}
          {!(row.score_breakdown?.required_skills?.matched || []).length && <span className="text-[11px] text-muted-foreground">None evidenced</span>}
        </div>
      ),
    },
    {
      label: "Missing skills",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.score_breakdown?.required_skills?.missing || []).slice(0, 6).map((skill) => (
            <span key={skill} className="rounded bg-warning/10 px-1.5 py-0.5 text-[10px] text-warning">{skill}</span>
          ))}
          {!(row.score_breakdown?.required_skills?.missing || []).length && <span className="text-[11px] text-muted-foreground">None</span>}
        </div>
      ),
    },
    {
      label: "Strengths",
      render: (row) => (
        <ul className="space-y-1">
          {(row.strengths || []).slice(0, 3).map((strength, index) => (
            <li key={index} className="text-[11px] leading-snug text-foreground/80">• {strength}</li>
          ))}
          {!(row.strengths || []).length && <span className="text-[11px] text-muted-foreground">Not analysed</span>}
        </ul>
      ),
    },
    {
      label: "Education",
      render: (row) => (
        <div className="space-y-0.5">
          {(row.extracted?.education || []).slice(0, 2).map((edu, index) => (
            <p key={index} className="text-[11px] leading-snug text-foreground/80">
              {[edu.degree, edu.institution].filter(Boolean).join(" · ")}
            </p>
          ))}
          {!(row.extracted?.education || []).length && <span className="text-[11px] text-muted-foreground">Not evidenced</span>}
        </div>
      ),
    },
  ];

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Talent"
        title="Candidate Comparison"
        description="Compare analysed candidates side by side. The platform never selects, rejects or ranks candidates for you."
        meta={<span>{pool.length} analysed candidates · up to 3 compared</span>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={jobId} onValueChange={(value) => { setJobId(value); setSelected([]); }}>
          <SelectTrigger className="h-9 w-[260px] bg-card text-[12.5px]"><SelectValue placeholder="All roles" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            {options.jobOpenings.map((job) => (
              <SelectItem key={job.id} value={job.id}>{job.title}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {pool.length ? (
        <>
          <SectionCard title="Select candidates" description="Choose up to three analysed resumes" icon={GitCompare} bodyClassName="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                  {["", "Candidate", "Role", "Match score", "Experience"].map((head) => (
                    <TableHead key={head} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{head}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pool.map((row) => {
                  const active = selected.includes(row.id);
                  return (
                    <TableRow
                      key={row.id}
                      className={cn("cursor-pointer hover:bg-secondary/40", active && "bg-primary/5")}
                      onClick={() => toggle(row.id)}
                    >
                      <TableCell className="w-8">
                        <input type="checkbox" checked={active} onChange={() => toggle(row.id)} aria-label={`Compare ${row.candidate_name}`} />
                      </TableCell>
                      <TableCell className="text-[12.5px] font-medium">{row.candidate_name || "Unnamed"}</TableCell>
                      <TableCell className="text-[12px]">
                        {options.jobOpenings.find((job) => job.id === row.job_opening)?.title || "Standalone"}
                      </TableCell>
                      <TableCell className="num text-[12px] font-semibold">{row.match_score ?? "—"}</TableCell>
                      <TableCell className="num text-[12px]">{row.extracted?.total_experience_years || 0} yrs</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </SectionCard>

          {chosen.length ? (
            <SectionCard title="Side-by-side comparison" description="Evidence from each analysed resume" icon={GitCompare} bodyClassName="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                      <TableHead className="w-[170px] text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Criterion</TableHead>
                      {chosen.map((row) => (
                        <TableHead key={row.id} className="min-w-[180px] text-[11px] font-semibold text-foreground">
                          {row.candidate_name || "Unnamed"}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.label}>
                        <TableCell className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{row.label}</TableCell>
                        {chosen.map((candidate) => (
                          <TableCell key={`${row.label}-${candidate.id}`}>{row.render(candidate)}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </SectionCard>
          ) : (
            <p className="rounded-lg border border-dashed border-border bg-card px-3 py-3 text-[12px] text-muted-foreground">
              Select up to three candidates above to compare their evidence side by side.
            </p>
          )}
        </>
      ) : (
        <EmptyState
          icon={ScanSearch}
          title="No analysed candidates yet"
          description="Run the resume analyzer against a job description, then compare the results here."
          action={<Button asChild size="sm" className="gap-1.5"><Link to="/resume-analyzer"><ScanSearch className="h-3.5 w-3.5" /> Open resume analyzer</Link></Button>}
        />
      )}

      <p className="rounded-lg border border-border bg-card px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        Scores are deterministic comparisons of resume evidence against a job description. They are not hiring probabilities and carry no automatic
        decision. Interview, reference and human judgement remain with your team.
      </p>
    </div>
  );
}