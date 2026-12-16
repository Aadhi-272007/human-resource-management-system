import { useMemo } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Network, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import SectionCard from "@/components/aasu/SectionCard";
import OrgNode from "@/components/organization/OrgNode";
import useOrgOptions from "@/hooks/useOrgOptions";

export const Route = createFileRoute("/_authed/organization")({
  ssr: false,
  head: () => ({ meta: [{ title: "Organization · AASU" }] }),
  component: OrganizationPage,
});

function OrganizationPage() {
  const options = useOrgOptions();
  const active = options.employees.filter((e) => e.employment_status !== "Inactive" && e.employment_status !== "Terminated");

  const { roots, childrenMap } = useMemo(() => {
    const map = {};
    const ids = new Set(active.map((e) => e.id));
    active.forEach((employee) => {
      const managerId = employee.reporting_manager && ids.has(employee.reporting_manager) ? employee.reporting_manager : "__root__";
      map[managerId] = map[managerId] || [];
      map[managerId].push(employee);
    });
    const sortNames = (rows) =>
      [...rows].sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    Object.keys(map).forEach((key) => {
      map[key] = sortNames(map[key]);
    });
    return { roots: map.__root__ || [], childrenMap: map };
  }, [active]);

  const deptName = (id) => options.departments.find((d) => d.id === id)?.name;
  const desigName = (id) => options.designations.find((d) => d.id === id)?.title;

  const departmentSummary = options.departments.map((department) => ({
    ...department,
    headcount: active.filter((e) => e.department === department.id).length,
    head: options.employees.find((e) => e.id === department.head_employee),
  }));

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="People"
        title="Organization"
        description="Reporting relationships and department structure across the company."
        meta={<span>{active.length} people in the active hierarchy</span>}
        actions={
          <Button asChild size="sm" className="h-9 gap-1.5 text-[12.5px]">
            <Link to="/employees" search={{ new: "1" }}><Plus className="h-3.5 w-3.5" /> Add employee</Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <SectionCard title="Reporting hierarchy" description="Managers and their direct reports" icon={Network}>
          {roots.length ? (
            <ul className="space-y-1.5">
              {roots.map((root) => (
                <OrgNode
                  key={root.id}
                  node={root}
                  childrenMap={childrenMap}
                  deptName={deptName}
                  desigName={desigName}
                />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Network}
              title="No reporting structure yet"
              description="Add employees and set a reporting manager to build the organisation chart."
              action={
                <Button asChild size="sm" className="gap-1.5">
                  <Link to="/employees" search={{ new: "1" }}><Plus className="h-3.5 w-3.5" /> Add employee</Link>
                </Button>
              }
            />
          )}
        </SectionCard>

        <SectionCard title="Departments" description="Heads and headcount" icon={Users} bodyClassName="p-0">
          {departmentSummary.length ? (
            <ul className="divide-y divide-border">
              {departmentSummary.map((department) => (
                <li key={department.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium">{department.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {department.head ? `${department.head.first_name} ${department.head.last_name}` : "No head assigned"}
                    </p>
                  </div>
                  <span className="num shrink-0 rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-semibold">
                    {department.headcount}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4">
              <EmptyState
                compact
                icon={Network}
                title="No departments"
                description="Create departments to structure the organisation."
                action={<Button asChild variant="outline" size="sm"><Link to="/departments">Create department</Link></Button>}
              />
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}