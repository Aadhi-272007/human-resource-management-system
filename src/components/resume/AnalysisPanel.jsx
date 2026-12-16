import { AlertTriangle, Award, BadgeCheck, Briefcase, GraduationCap, Lightbulb, MessageCircleQuestion, Target } from "lucide-react";
import SectionCard from "@/components/aasu/SectionCard";

function ScoreBar({ label, weight, score, detail }) {
  const percent = weight ? Math.min(100, Math.round((score / weight) * 100)) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="text-foreground/80">{label}</span>
        <span className="num text-muted-foreground">{score ?? 0} / {weight}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      {detail && <p className="mt-1 text-[10.5px] text-muted-foreground">{detail}</p>}
    </div>
  );
}

const ListBlock = ({ icon: Icon, title, items, tone = "default" }) => (
  <SectionCard title={title} icon={Icon}>
    {items?.length ? (
      <ul className="space-y-1.5">
        {items.map((item, index) => (
          <li key={`${title}-${index}`} className={`flex gap-2 text-[12px] leading-relaxed ${tone === "warning" ? "text-warning" : "text-foreground/80"}`}>
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current opacity-60" />
            <span>{typeof item === "string" ? item : item.name || JSON.stringify(item)}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-xs text-muted-foreground">Not evidenced in the resume.</p>
    )}
  </SectionCard>
);

export default function AnalysisPanel({ analysis, jobTitle }) {
  if (!analysis) return null;
  const extracted = analysis.extracted || {};
  const breakdown = analysis.score_breakdown || {};
  const evidence = analysis.evidence || {};

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-heading text-[15px] font-bold">{analysis.candidate_name || extracted.name || "Candidate"}</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {extracted.professional_summary || "No professional summary found in the document."}
            </p>
          </div>
          {analysis.match_score !== null && analysis.match_score !== undefined && (
            <div className="rounded-lg bg-primary/8 px-3 py-2 text-center">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Role match score</p>
              <p className="num text-[22px] font-bold leading-none text-primary">{analysis.match_score}</p>
              <p className="text-[9.5px] text-muted-foreground">of 100 · not a hiring decision</p>
            </div>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-[11.5px] sm:grid-cols-4">
          <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Email</span><span className="break-all">{extracted.email || "Unknown"}</span></div>
          <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Phone</span><span>{extracted.phone || "Unknown"}</span></div>
          <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Location</span><span>{extracted.location || "Unknown"}</span></div>
          <div><span className="block text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Experience</span><span className="num">{extracted.total_experience_years || 0} years</span></div>
        </div>
      </div>

      <SectionCard title="Candidate summary" icon={Target}>
        <p className="text-[12.5px] leading-relaxed text-foreground/80">{analysis.summary || "No summary returned."}</p>
      </SectionCard>

      {jobTitle && (
        <SectionCard title={`Match against ${jobTitle}`} description="Deterministic weighted score with supporting evidence" icon={Target}>
          <div className="space-y-3">
            <ScoreBar label="Required skills" weight={40} score={breakdown.required_skills?.score} detail={(breakdown.required_skills?.matched || []).length ? `Matched: ${breakdown.required_skills.matched.join(", ")}` : "No required skill matched."} />
            <ScoreBar label="Relevant experience" weight={25} score={breakdown.relevant_experience?.score} detail={evidence.experience_evidence} />
            <ScoreBar label="Projects" weight={20} score={breakdown.projects?.score} detail={`${breakdown.projects?.project_count ?? 0} project(s) evidenced`} />
            <ScoreBar label="Preferred skills" weight={10} score={breakdown.preferred_skills?.score} detail={(breakdown.preferred_skills?.matched || []).length ? `Matched: ${breakdown.preferred_skills.matched.join(", ")}` : "No preferred skill matched."} />
            <ScoreBar label="Certifications" weight={5} score={breakdown.certifications?.score} detail={`${breakdown.certifications?.count ?? 0} certification(s) listed`} />
          </div>
          {(breakdown.required_skills?.missing || []).length > 0 && (
            <div className="mt-3 rounded-lg bg-warning/10 px-3 py-2">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-warning">Required skills not evidenced</p>
              <p className="mt-1 text-[12px] text-warning">{breakdown.required_skills.missing.join(", ")}</p>
            </div>
          )}
        </SectionCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Skills analysis" icon={BadgeCheck}>
          <p className="text-[12px] leading-relaxed text-foreground/80">{analysis.skills_analysis || "No analysis returned."}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[...(extracted.technical_skills || []), ...(extracted.frameworks || []), ...(extracted.tools || [])].slice(0, 24).map((skill) => (
              <span key={skill} className="rounded-md bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium text-foreground/80">{skill}</span>
            ))}
          </div>
        </SectionCard>
        <SectionCard title="Experience analysis" icon={Briefcase}>
          <p className="text-[12px] leading-relaxed text-foreground/80">{analysis.experience_analysis || "No analysis returned."}</p>
          {extracted.experience?.length ? (
            <ul className="mt-2 space-y-1">
              {extracted.experience.slice(0, 5).map((role, index) => (
                <li key={index} className="text-[11.5px] text-muted-foreground">
                  {[role.title, role.company, role.from && role.to ? `${role.from}–${role.to}` : role.from || role.to].filter(Boolean).join(" · ")}
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
        <SectionCard title="Project relevance" icon={Target}>
          <p className="text-[12px] leading-relaxed text-foreground/80">{analysis.project_relevance || "No analysis returned."}</p>
        </SectionCard>
        <SectionCard title="Education relevance" icon={GraduationCap}>
          <p className="text-[12px] leading-relaxed text-foreground/80">{analysis.education_relevance || "No analysis returned."}</p>
          {extracted.education?.length ? (
            <ul className="mt-2 space-y-1">
              {extracted.education.map((row, index) => (
                <li key={index} className="text-[11.5px] text-muted-foreground">
                  {[row.degree, row.institution, row.graduation_year].filter(Boolean).join(" · ")}
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ListBlock icon={Award} title="Strengths" items={analysis.strengths} />
        <ListBlock icon={AlertTriangle} title="Skill gaps" items={analysis.missing_skills} tone="warning" />
        <ListBlock icon={MessageCircleQuestion} title="Suggested interview questions" items={analysis.interview_questions} />
        <ListBlock icon={Lightbulb} title="Resume improvements" items={analysis.improvements} />
      </div>

      <p className="rounded-lg border border-border bg-card px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        The match score is a deterministic weighted comparison against the selected job description. It is not a hiring probability, and no candidate is
        automatically rejected or selected. All decisions remain with your recruiting team.
      </p>
    </div>
  );
}