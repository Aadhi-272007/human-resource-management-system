import { db } from "@/lib/db";

import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarRange, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";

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
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, formatDate } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/holidays")({
  ssr: false,
  head: () => ({ meta: [{ title: "Holidays · AASU" }] }),
  component: HolidaysPage,
});

const YEAR = new Date().getFullYear();
const EMPTY = { name: "", date: "", holiday_type: "Public", location: "", description: "" };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function HolidaysPage() {
  const options = useOrgOptions();
  const [rows, setRows] = useState([]);
  const [year, setYear] = useState(String(YEAR));
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [month, setMonth] = useState(`${YEAR}-01`);

  const load = async () => {
    const result = await db.entities.Holiday.list("date", 300);
    setRows(asList(result));
  };

  useEffect(() => {
    load();
  }, []);

  const yearRows = rows.filter((row) => String(row.date || "").startsWith(year));

  const save = async () => {
    setError("");
    if (!form.name.trim() || !form.date) {
      setError("Holiday name and date are required.");
      return;
    }
    const duplicate = rows.find((row) => row.date === form.date);
    if (duplicate) {
      setError(`A holiday already exists on ${formatDate(form.date)} (${duplicate.name}).`);
      return;
    }
    setSaving(true);
    try {
      const created = await db.entities.Holiday.create({
        ...form,
        year: Number(form.date.slice(0, 4)),
      });
      await logAudit({ action: "Holiday created", entity: "Holiday", entity_id: created.id, summary: `${form.name} on ${form.date}` });
      setFormOpen(false);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setError(err?.message || "Could not save the holiday.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    await db.entities.Holiday.delete(confirm.id);
    await logAudit({ action: "Holiday deleted", entity: "Holiday", entity_id: confirm.id, summary: `${confirm.name} removed` });
    setConfirm(null);
    await load();
  };

  const calendarCells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const offset = (first.getUTCDay() + 6) % 7;
    const cells = Array.from({ length: offset }, () => null);
    for (let day = 1; day <= days; day += 1) {
      const iso = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({ day, iso, holiday: rows.find((row) => row.date === iso) });
    }
    return cells;
  }, [month, rows]);

  const shiftMonth = (delta) => {
    const [y, m] = month.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Workforce"
        title="Holidays"
        description="Company holiday calendar used for leave planning and attendance."
        meta={<span>{yearRows.length} holidays in {year}</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setForm(EMPTY); setError(""); setFormOpen(true); }}>
            <Plus className="h-3.5 w-3.5" /> Add holiday
          </Button>
        }
      />

      <div className="flex items-center gap-2">
        <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Year</Label>
        <Select value={year} onValueChange={setYear}>
          <SelectTrigger className="h-9 w-[120px] bg-card text-[12.5px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[YEAR - 1, YEAR, YEAR + 1].map((y) => (
              <SelectItem key={y} value={String(y)}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="list">
        <TabsList className="flex h-auto justify-start gap-1 bg-transparent p-0">
          {[["list", "Holiday list"], ["calendar", "Calendar view"]].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-8 rounded-md border border-border bg-card px-3 text-[11.5px] data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="list" className="mt-4">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {yearRows.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                    {["Holiday", "Date", "Type", "Location", "Description", ""].map((h) => (
                      <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {yearRows.map((row) => (
                    <TableRow key={row.id} className="hover:bg-secondary/40">
                      <TableCell className="text-[12.5px] font-semibold">{row.name}</TableCell>
                      <TableCell className="num text-[11.5px]">{formatDate(row.date)}</TableCell>
                      <TableCell className="text-[12px]">{row.holiday_type}</TableCell>
                      <TableCell className="text-[12px]">
                        {options.locations.find((l) => l.id === row.location)?.name || "All locations"}
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate text-[11.5px] text-muted-foreground">{row.description || "—"}</TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete holiday" onClick={() => setConfirm(row)}>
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
                <EmptyState
                  icon={CalendarRange}
                  title={`No holidays recorded for ${year}`}
                  description="Add the company holiday calendar so leave planning accounts for it."
                  action={<Button size="sm" className="gap-1.5" onClick={() => setFormOpen(true)}><Plus className="h-3.5 w-3.5" /> Add holiday</Button>}
                />
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <SectionCard
            title="Holiday calendar"
            description="Month view with company holidays"
            icon={CalendarRange}
            action={
              <div className="flex gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => shiftMonth(1)} aria-label="Next month">
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            }
          >
            <p className="mb-2 font-heading text-sm font-semibold">
              {new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}
            </p>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((day) => (
                <div key={day} className="pb-1 text-center text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{day}</div>
              ))}
              {calendarCells.map((cell, index) => (
                <div
                  key={cell ? cell.iso : `empty-${index}`}
                  className={`min-h-[62px] rounded-md border p-1.5 ${cell ? (cell.holiday ? "border-warning/40 bg-warning/10" : "border-border bg-card") : "border-transparent"}`}
                >
                  {cell && (
                    <>
                      <span className="num text-[11px] font-semibold text-foreground/80">{cell.day}</span>
                      {cell.holiday && <p className="mt-0.5 text-[9.5px] font-medium leading-tight text-warning">{cell.holiday.name}</p>}
                    </>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add holiday</DialogTitle>
            <DialogDescription>Only one holiday can be recorded per date.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Holiday name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Republic Day" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Date</Label>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Type</Label>
              <Select value={form.holiday_type} onValueChange={(v) => setForm({ ...form, holiday_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Public", "Company", "Optional", "Regional"].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Applicable location</Label>
              <Select value={form.location || "all"} onValueChange={(v) => setForm({ ...form, location: v === "all" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="All locations" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All locations</SelectItem>
                  {options.locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Description</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Add holiday"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete holiday"
        description={`${confirm?.name} on ${formatDate(confirm?.date)} will be removed from the calendar.`}
        confirmLabel="Delete"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}