import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Search, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import { asList, downloadCsv, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/audit-logs")({
  ssr: false,
  head: () => ({ meta: [{ title: "Audit Logs · AASU" }] }),
  component: AuditLogsPage,
});

function AuditLogsPage() {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState("");
  const [entity, setEntity] = useState("all");

  const load = useCallback(async () => {
    const result = await db.entities.AuditLog.list("-created_date", 500);
    setRows(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const entities = useMemo(() => [...new Set(rows.map((row) => row.entity).filter(Boolean))].sort(), [rows]);

  const filtered = rows.filter((row) => {
    const term = query.trim().toLowerCase();
    const matchesTerm =
      !term ||
      String(row.action || "").toLowerCase().includes(term) ||
      String(row.summary || "").toLowerCase().includes(term) ||
      String(row.actor_email || "").toLowerCase().includes(term);
    const matchesEntity = entity === "all" || row.entity === entity;
    return matchesTerm && matchesEntity;
  });

  const exportCsv = () => {
    downloadCsv("aasu-audit-logs.csv", [
      ["Timestamp", "Actor", "Action", "Entity", "Summary"],
      ...filtered.map((row) => [row.created_date, row.actor_name || row.actor_email, row.action, row.entity, row.summary]),
    ]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="More"
        title="Audit Logs"
        description="An append-only record of employee, payroll, recruitment, document and AI activity."
        meta={<span>{filtered.length} events</span>}
        actions={
          <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search action, summary or actor" className="h-9 bg-card pl-8 text-[12.5px]" />
        </div>
        <Select value={entity} onValueChange={setEntity}>
          <SelectTrigger className="h-9 w-[190px] bg-card text-[12.5px]"><SelectValue placeholder="All entities" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All entities</SelectItem>
            {entities.map((name) => (
              <SelectItem key={name} value={name}>{name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {filtered.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Timestamp", "Actor", "Action", "Entity", "Summary"].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="num text-[11px] text-muted-foreground">{formatDateTime(row.created_date)}</TableCell>
                  <TableCell className="text-[12px]">{row.actor_name || row.actor_email || "—"}</TableCell>
                  <TableCell className="text-[12px] font-medium">{row.action}</TableCell>
                  <TableCell className="text-[11.5px] text-muted-foreground">{row.entity || "—"}</TableCell>
                  <TableCell className="max-w-[380px] truncate text-[11.5px] text-muted-foreground">{row.summary || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={ShieldCheck}
              title={rows.length ? "No events match this filter" : "No audit events yet"}
              description="Employee, payroll, recruitment and configuration changes are recorded here automatically and cannot be edited from the app."
            />
          </div>
        )}
      </div>
    </div>
  );
}