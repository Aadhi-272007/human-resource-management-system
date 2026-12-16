import { db } from "@/lib/db";

import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowUpDown,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserX,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import EmployeeForm from "@/components/employees/EmployeeForm";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, downloadCsv, formatDate, initials, isEmail, parseCsv, todayISO } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/employees/")({
  ssr: false,
  validateSearch: (search) => ({
    q: search.q || undefined,
    new: search.new || undefined,
  }),
  head: () => ({ meta: [{ title: "Employee Directory · AASU" }] }),
  component: EmployeesPage,
});

const PAGE_SIZE = 10;

function EmployeesPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const options = useOrgOptions();
  const [query, setQuery] = useState(search.q || "");
  const [department, setDepartment] = useState("all");
  const [designation, setDesignation] = useState("all");
  const [status, setStatus] = useState("all");
  const [sortKey, setSortKey] = useState("name");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(search.new === "1");
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [importMessage, setImportMessage] = useState("");

  const deptName = (id) => options.departments.find((d) => d.id === id)?.name || "—";
  const desigName = (id) => options.designations.find((d) => d.id === id)?.title || "—";
  const managerName = (id) => {
    const manager = options.employees.find((e) => e.id === id);
    return manager ? `${manager.first_name} ${manager.last_name}` : "—";
  };

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const rows = options.employees.filter((employee) => {
      const matchesTerm =
        !term ||
        `${employee.first_name} ${employee.last_name}`.toLowerCase().includes(term) ||
        String(employee.email || "").toLowerCase().includes(term) ||
        String(employee.employee_code || "").toLowerCase().includes(term);
      const matchesDept = department === "all" || employee.department === department;
      const matchesDesig = designation === "all" || employee.designation === designation;
      const matchesStatus = status === "all" || employee.employment_status === status;
      return matchesTerm && matchesDept && matchesDesig && matchesStatus;
    });
    return rows.sort((a, b) => {
      if (sortKey === "joined") return String(b.joining_date || "").localeCompare(String(a.joining_date || ""));
      if (sortKey === "code") return String(a.employee_code || "").localeCompare(String(b.employee_code || ""));
      return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`);
    });
  }, [options.employees, query, department, designation, status, sortKey]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const exportCsv = () => {
    downloadCsv(`aasu-employees-${todayISO()}.csv`, [
      ["Employee ID", "First name", "Last name", "Email", "Phone", "Department", "Designation", "Manager", "Joining date", "Status"],
      ...filtered.map((e) => [
        e.employee_code,
        e.first_name,
        e.last_name,
        e.email,
        e.phone,
        deptName(e.department),
        desigName(e.designation),
        managerName(e.reporting_manager),
        e.joining_date,
        e.employment_status,
      ]),
    ]);
  };

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsv(text);
    const valid = [];
    const skipped = [];
    parsed.forEach((row) => {
      const first = row.first_name || row["first name"];
      const last = row.last_name || row["last name"];
      const email = (row.email || "").toLowerCase();
      if (!first || !last || !isEmail(email)) {
        skipped.push(`${first || "?"} ${last || ""}`.trim() || "unnamed row");
        return;
      }
      if (options.employees.some((e) => String(e.email || "").toLowerCase() === email)) {
        skipped.push(`${first} ${last} (duplicate)`);
        return;
      }
      valid.push({
        first_name: first,
        last_name: last,
        email,
        employee_code: row.employee_id || row.employee_code || "",
        phone: row.phone || "",
        joining_date: row.joining_date || "",
        employment_status: "Active",
        employment_type: row.employment_type || "Full-time",
      });
    });

    if (valid.length) {
      await db.entities.Employee.bulkCreate(valid);
      await logAudit({
        action: "Employee import",
        entity: "Employee",
        summary: `${valid.length} employee record(s) imported from CSV`,
      });
      await options.reload();
    }
    setImportMessage(
      `${valid.length} imported${skipped.length ? `, ${skipped.length} skipped: ${skipped.slice(0, 3).join(", ")}` : ""}.`,
    );
  };

  const deactivate = async () => {
    await db.entities.Employee.update(confirm.id, {
      employment_status: "Inactive",
      exit_date: todayISO(),
    });
    await logAudit({
      action: "Employee deactivated",
      entity: "Employee",
      entity_id: confirm.id,
      summary: `${confirm.first_name} ${confirm.last_name} deactivated`,
    });
    setConfirm(null);
    await options.reload();
  };

  const remove = async () => {
    await db.entities.Employee.delete(confirm.id);
    await logAudit({
      action: "Employee deleted",
      entity: "Employee",
      entity_id: confirm.id,
      summary: `${confirm.first_name} ${confirm.last_name} record deleted`,
    });
    setConfirm(null);
    await options.reload();
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="People"
        title="Employee Directory"
        description="Every employee record, with department, designation and reporting line."
        meta={
          <>
            <span>{filtered.length} records</span>
            <span>{options.employees.filter((e) => e.employment_status === "Active").length} active</span>
          </>
        }
        actions={
          <>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[12.5px] font-medium hover:border-primary/30">
              <Upload className="h-3.5 w-3.5" /> Import CSV
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv} />
            </label>
            <Button
              size="sm"
              className="h-9 gap-1.5 text-[12.5px]"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add employee
            </Button>
          </>
        }
      />

      {importMessage && (
        <p className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">{importMessage}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              navigate({ search: { q: e.target.value || undefined }, replace: true });
            }}
            placeholder="Search by name, email or employee ID"
            className="h-9 bg-card pl-8 text-[12.5px]"
          />
        </div>
        <Select value={department} onValueChange={(v) => { setDepartment(v); setPage(1); }}>
          <SelectTrigger className="h-9 w-[160px] bg-card text-[12.5px]"><SelectValue placeholder="Department" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {options.departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={designation} onValueChange={(v) => { setDesignation(v); setPage(1); }}>
          <SelectTrigger className="h-9 w-[160px] bg-card text-[12.5px]"><SelectValue placeholder="Designation" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All designations</SelectItem>
            {options.designations.map((d) => (
              <SelectItem key={d.id} value={d.id}>{d.title}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="h-9 w-[140px] bg-card text-[12.5px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {["Active", "Probation", "On Leave", "Inactive", "Terminated"].map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 text-[12.5px]"
          onClick={() => setSortKey(sortKey === "name" ? "joined" : sortKey === "joined" ? "code" : "name")}
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          {sortKey === "name" ? "Name" : sortKey === "joined" ? "Newest joiners" : "Employee ID"}
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Employee", "Employee ID", "Department", "Designation", "Manager", "Joining date", "Status", ""].map((head) => (
                  <TableHead key={head} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    {head}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((employee) => (
                <TableRow key={employee.id} className="hover:bg-secondary/40">
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-[11px] font-bold text-primary">
                        {initials(`${employee.first_name} ${employee.last_name}`)}
                      </span>
                      <div className="min-w-0">
                        <Link
                          to="/employees/$employeeId"
                          params={{ employeeId: employee.id }}
                          className="block truncate text-[12.5px] font-semibold text-foreground hover:text-primary"
                        >
                          {employee.first_name} {employee.last_name}
                        </Link>
                        <span className="block truncate text-[11px] text-muted-foreground">{employee.email}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="num text-[11.5px] text-muted-foreground">{employee.employee_code || "—"}</TableCell>
                  <TableCell className="text-[12px]">{deptName(employee.department)}</TableCell>
                  <TableCell className="text-[12px]">{desigName(employee.designation)}</TableCell>
                  <TableCell className="text-[12px]">{managerName(employee.reporting_manager)}</TableCell>
                  <TableCell className="num text-[11.5px] text-muted-foreground">{formatDate(employee.joining_date)}</TableCell>
                  <TableCell><StatusPill status={employee.employment_status} /></TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button asChild variant="ghost" size="icon" className="h-7 w-7" aria-label="View employee">
                        <Link to="/employees/$employeeId" params={{ employeeId: employee.id }}>
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label="Edit employee"
                        onClick={() => {
                          setEditing(employee);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label="Deactivate employee"
                        onClick={() => setConfirm({ mode: "deactivate", ...employee })}
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-danger"
                        aria-label="Delete employee"
                        onClick={() => setConfirm({ mode: "delete", ...employee })}
                      >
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
              icon={Users}
              title={options.employees.length ? "No employees match these filters" : "No employees yet"}
              description={
                options.employees.length
                  ? "Adjust the search term, department or status filters."
                  : "Add your first employee, or import an existing list from CSV."
              }
              action={
                <Button size="sm" className="gap-1.5" onClick={() => { setEditing(null); setFormOpen(true); }}>
                  <Plus className="h-3.5 w-3.5" /> Add employee
                </Button>
              }
            />
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
            <p className="num text-[11px] text-muted-foreground">
              {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} of {filtered.length}
            </p>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" className="h-7 text-[11.5px]" disabled={current === 1} onClick={() => setPage(current - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" className="h-7 text-[11.5px]" disabled={current === pageCount} onClick={() => setPage(current + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <EmployeeForm
        open={formOpen}
        onOpenChange={(value) => {
          setFormOpen(value);
          if (!value) setEditing(null);
        }}
        employee={editing}
        options={options}
        existing={options.employees}
        onSaved={options.reload}
      />

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title={confirm?.mode === "delete" ? "Delete employee record" : "Deactivate employee"}
        description={
          confirm?.mode === "delete"
            ? `This permanently removes ${confirm?.first_name} ${confirm?.last_name} from the directory. Attendance, leave and payslip history keep the employee name for reference.`
            : `${confirm?.first_name} ${confirm?.last_name} will be marked inactive with today's exit date. Records stay available for reporting.`
        }
        confirmLabel={confirm?.mode === "delete" ? "Delete record" : "Deactivate"}
        destructive={confirm?.mode === "delete"}
        onConfirm={confirm?.mode === "delete" ? remove : deactivate}
      />
    </div>
  );
}