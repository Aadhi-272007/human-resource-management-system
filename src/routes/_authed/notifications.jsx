import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import { asList, formatDateTime } from "@/lib/format";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/notifications")({
  ssr: false,
  head: () => ({ meta: [{ title: "Notifications · AASU" }] }),
  component: NotificationsPage,
});

const TYPE_TONE = {
  Leave: "bg-warning/10 text-warning",
  Attendance: "bg-primary/10 text-primary",
  Interview: "bg-accent/30 text-accent-foreground",
  Recruitment: "bg-primary/10 text-primary",
  Payroll: "bg-success/10 text-success",
  Document: "bg-danger/10 text-danger",
  Onboarding: "bg-primary/10 text-primary",
  System: "bg-secondary text-muted-foreground",
};

function NotificationsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);

  const load = useCallback(async () => {
    const result = await db.entities.Notification.list("-created_date", 300);
    setRows(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const email = user?.email || "";
  const isRead = (row) => (row.read_by || []).includes(email);
  const unread = useMemo(() => rows.filter((row) => !isRead(row)), [rows, email]);

  const markRead = async (row) => {
    if (isRead(row)) return;
    await db.entities.Notification.update(row.id, { read_by: [...(row.read_by || []), email] });
    await load();
  };

  const markAllRead = async () => {
    const pending = unread;
    if (!pending.length) return;
    await db.entities.Notification.bulkUpdate(
      pending.map((row) => ({ id: row.id, read_by: [...(row.read_by || []), email] })),
    );
    await load();
  };

  const list = (items) =>
    items.length ? (
      <ul className="divide-y divide-border">
        {items.map((row) => (
          <li key={row.id} className={cn("flex items-start gap-3 px-4 py-3", !isRead(row) && "bg-primary/[0.03]")}>
            <span className={cn("mt-0.5 rounded-md px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em]", TYPE_TONE[row.type] || TYPE_TONE.System)}>
              {row.type || "System"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold">{row.title}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{row.message}</p>
              <p className="num mt-1 text-[10px] text-muted-foreground/80">{formatDateTime(row.created_date)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {row.link && (
                <Button asChild variant="ghost" size="sm" className="h-7 text-[11px]">
                  <Link to={row.link}>Open</Link>
                </Button>
              )}
              {!isRead(row) && (
                <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground" onClick={() => markRead(row)}>
                  Mark read
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    ) : (
      <div className="p-4">
        <EmptyState compact icon={Bell} title="No notifications" description="Leave, attendance, payroll, interview and document alerts appear here." />
      </div>
    );

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="More"
        title="Notifications"
        description="Operational alerts across leave, attendance, recruitment, payroll and documents."
        meta={<span>{unread.length} unread · {rows.length} total</span>}
        actions={
          <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={markAllRead} disabled={!unread.length}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </Button>
        }
      />

      <Tabs defaultValue="all">
        <TabsList className="flex h-auto justify-start gap-1 bg-transparent p-0">
          {[["all", "All"], ["unread", `Unread${unread.length ? ` (${unread.length})` : ""}`]].map(([value, label]) => (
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
          <SectionCard bodyClassName="p-0">{list(rows)}</SectionCard>
        </TabsContent>
        <TabsContent value="unread" className="mt-4">
          <SectionCard bodyClassName="p-0">{list(unread)}</SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}