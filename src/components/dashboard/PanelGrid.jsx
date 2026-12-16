import { Link } from "@tanstack/react-router";
import {
  CalendarClock,
  CalendarRange,
  ClipboardList,
  FileWarning,
  Lightbulb,
  ScrollText,
} from "lucide-react";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import { formatDate } from "@/lib/format";

const linkClass = "text-[11px] font-semibold text-primary hover:underline";

function ListRows({ items, empty, render }) {
  if (!items?.length) return empty;
  return <ul className="divide-y divide-border">{items.map((item) => render(item))}</ul>;
}

export default function PanelGrid({ data }) {
  const approvals = data?.approvals || [];
  const activities = data?.activities || [];
  const interviews = data?.interviews || [];
  const holidays = data?.holidays || [];
  const documents = data?.documents || [];
  const insights = data?.insights || [];

  return (
    <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <SectionCard
        title="Pending approvals"
        description="Awaiting your decision"
        icon={ClipboardList}
        bodyClassName="p-0"
        action={<Link to="/leave" className={linkClass}>Open</Link>}
      >
        <ListRows
          items={approvals}
          empty={
            <div className="p-4">
              <EmptyState compact icon={ClipboardList} title="Nothing pending" description="Leave requests and corrections needing approval appear here." />
            </div>
          }
          render={(item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-foreground">{item.title}</p>
                <p className="truncate text-[11px] text-muted-foreground">{item.meta}</p>
              </div>
              <span className="shrink-0 rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-semibold text-warning">
                {item.kind}
              </span>
            </li>
          )}
        />
      </SectionCard>

      <SectionCard
        title="Recent activity"
        description="Latest audit events"
        icon={ScrollText}
        bodyClassName="p-0"
        action={<Link to="/audit-logs" className={linkClass}>Open</Link>}
      >
        <ListRows
          items={activities}
          empty={
            <div className="p-4">
              <EmptyState compact icon={ScrollText} title="No activity yet" description="Employee, payroll and recruitment actions are logged here automatically." />
            </div>
          }
          render={(item) => (
            <li key={item.id} className="px-4 py-2.5">
              <p className="truncate text-[12.5px] font-medium text-foreground">{item.action}</p>
              <p className="truncate text-[11px] text-muted-foreground">{item.summary}</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground/80">{item.actor} · {item.time}</p>
            </li>
          )}
        />
      </SectionCard>

      <SectionCard
        title="Upcoming interviews"
        description="Next scheduled rounds"
        icon={CalendarClock}
        bodyClassName="p-0"
        action={<Link to="/interviews" className={linkClass}>Open</Link>}
      >
        <ListRows
          items={interviews}
          empty={
            <div className="p-4">
              <EmptyState compact icon={CalendarClock} title="No interviews scheduled" description="Schedule interview rounds from a candidate's application." />
            </div>
          }
          render={(item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-foreground">{item.candidate}</p>
                <p className="truncate text-[11px] text-muted-foreground">{item.role}</p>
              </div>
              <span className="num shrink-0 text-[10.5px] text-muted-foreground">{item.when}</span>
            </li>
          )}
        />
      </SectionCard>

      <SectionCard
        title="Upcoming holidays"
        description="Company calendar"
        icon={CalendarRange}
        bodyClassName="p-0"
        action={<Link to="/holidays" className={linkClass}>Open</Link>}
      >
        <ListRows
          items={holidays}
          empty={
            <div className="p-4">
              <EmptyState compact icon={CalendarRange} title="No holidays configured" description="Add the holiday calendar for the year to plan leave around it." />
            </div>
          }
          render={(item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-foreground">{item.name}</p>
                <p className="truncate text-[11px] text-muted-foreground">{item.type}</p>
              </div>
              <span className="num shrink-0 text-[10.5px] text-muted-foreground">{formatDate(item.date)}</span>
            </li>
          )}
        />
      </SectionCard>

      <SectionCard
        title="Document expiry"
        description="Within the next 60 days"
        icon={FileWarning}
        bodyClassName="p-0"
        action={<Link to="/documents" className={linkClass}>Open</Link>}
      >
        <ListRows
          items={documents}
          empty={
            <div className="p-4">
              <EmptyState compact icon={FileWarning} title="No expiring documents" description="Contracts, certificates and IDs with expiry dates are tracked here." />
            </div>
          }
          render={(item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-foreground">{item.title}</p>
                <p className="truncate text-[11px] text-muted-foreground">{item.employee}</p>
              </div>
              <span className="num shrink-0 text-[10.5px] text-warning">{formatDate(item.expiry)}</span>
            </li>
          )}
        />
      </SectionCard>

      <SectionCard
        title="Workforce insights"
        description="Derived from your records"
        icon={Lightbulb}
        bodyClassName="p-4"
      >
        {insights.length ? (
          <ul className="space-y-2.5">
            {insights.map((insight) => (
              <li key={insight} className="flex gap-2 text-[12px] leading-relaxed text-foreground/80">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{insight}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            compact
            icon={Lightbulb}
            title="No insights yet"
            description="Insights appear once employees, attendance and recruitment records exist."
          />
        )}
      </SectionCard>
    </div>
  );
}