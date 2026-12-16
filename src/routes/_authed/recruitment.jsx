import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { Briefcase, Plus, UsersRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList } from "@/lib/format";
import { logAudit } from "@/lib/audit";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/recruitment")({
  ssr: false,
  head: () => ({ meta: [{ title: "Recruitment Pipeline · AASU" }] }),
  component: RecruitmentPage,
});

const STAGES = ["Applied", "Resume Analysis", "Screening", "Shortlisted", "Interview", "Selected", "Offered", "Hired", "Rejected"];

const STAGE_ACCENT = {
  Applied: "bg-secondary",
  "Resume Analysis": "bg-primary/10",
  Screening: "bg-primary/10",
  Shortlisted: "bg-accent/30",
  Interview: "bg-accent/40",
  Selected: "bg-success/10",
  Offered: "bg-success/10",
  Hired: "bg-success/20",
  Rejected: "bg-danger/10",
};

function RecruitmentPage() {
  const options = useOrgOptions();
  const [applications, setApplications] = useState([]);
  const [jobFilter, setJobFilter] = useState("all");

  const load = useCallback(async () => {
    const result = await db.entities.Application.list("-created_date", 500);
    setApplications(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () => applications.filter((app) => jobFilter === "all" || app.job_opening === jobFilter),
    [applications, jobFilter],
  );

  const onDragEnd = async (result) => {
    if (!result.destination) return;
    const stage = STAGES[Number(result.destination.droppableId)];
    const application = applications.find((app) => app.id === result.draggableId);
    if (!application || !stage || application.stage === stage) return;

    setApplications((prev) => prev.map((app) => (app.id === application.id ? { ...app, stage } : app)));
    await db.entities.Application.update(application.id, {
      stage,
      stage_updated_at: new Date().toISOString(),
    });
    await logAudit({
      action: "Pipeline stage changed",
      entity: "Application",
      entity_id: application.id,
      summary: `${application.candidate_name} moved to ${stage}`,
    });
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Talent"
        title="Recruitment"
        description="Drag candidates between stages. Every move is recorded in the audit trail; hiring decisions stay human."
        meta={<span>{filtered.length} applications in view</span>}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]">
              <Link to="/job-openings"><Briefcase className="h-3.5 w-3.5" /> Job openings</Link>
            </Button>
            <Button asChild size="sm" className="h-9 gap-1.5 text-[12.5px]">
              <Link to="/candidates"><Plus className="h-3.5 w-3.5" /> Add candidate</Link>
            </Button>
          </>
        }
      />

      <div className="flex items-center gap-2">
        <Select value={jobFilter} onValueChange={setJobFilter}>
          <SelectTrigger className="h-9 w-[240px] bg-card text-[12.5px]"><SelectValue placeholder="All roles" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            {options.jobOpenings.map((job) => (
              <SelectItem key={job.id} value={job.id}>{job.title}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filtered.length ? (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-3">
            {STAGES.map((stage, index) => {
              const cards = filtered.filter((app) => (app.stage || "Applied") === stage);
              return (
                <Droppable droppableId={String(index)} key={stage}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={cn(
                        "flex w-[248px] shrink-0 flex-col rounded-xl border border-border bg-card",
                        snapshot.isDraggingOver && "border-primary/40 bg-primary/[0.03]",
                      )}
                    >
                      <div className={cn("flex items-center justify-between rounded-t-xl px-3 py-2", STAGE_ACCENT[stage])}>
                        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-foreground/80">{stage}</p>
                        <span className="num rounded bg-card/70 px-1.5 py-0.5 text-[10px] font-semibold">{cards.length}</span>
                      </div>
                      <div className="min-h-[120px] flex-1 space-y-2 p-2">
                        {cards.map((app, cardIndex) => (
                          <Draggable draggableId={app.id} index={cardIndex} key={app.id}>
                            {(dragProvided) => (
                              <div
                                ref={dragProvided.innerRef}
                                {...dragProvided.draggableProps}
                                {...dragProvided.dragHandleProps}
                                className="rounded-lg border border-border bg-card p-2.5 shadow-sm transition-shadow hover:shadow"
                              >
                                <p className="truncate text-[12px] font-semibold">{app.candidate_name}</p>
                                <p className="truncate text-[10.5px] text-muted-foreground">{app.job_title || "No role"}</p>
                                <div className="mt-1.5 flex items-center justify-between">
                                  <span className="num text-[10px] text-muted-foreground">
                                    {app.match_score !== null && app.match_score !== undefined ? `Match ${app.match_score}` : "No score"}
                                  </span>
                                  {app.applied_date && <span className="num text-[10px] text-muted-foreground">{app.applied_date}</span>}
                                </div>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    </div>
                  )}
                </Droppable>
              );
            })}
          </div>
        </DragDropContext>
      ) : (
        <EmptyState
          icon={UsersRound}
          title="No applications yet"
          description="Create a job opening and add candidates to start the pipeline."
          action={
            <div className="flex gap-2">
              <Button asChild size="sm" className="gap-1.5">
                <Link to="/job-openings" search={{ new: "1" }}><Plus className="h-3.5 w-3.5" /> Create job opening</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/candidates">Add candidate</Link>
              </Button>
            </div>
          }
        />
      )}
    </div>
  );
}