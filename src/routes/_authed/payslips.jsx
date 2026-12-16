import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Eye, FileText, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import PayslipView from "@/components/payroll/PayslipView";
import { asList, downloadCsv, money } from "@/lib/format";
import { downloadPayslipPdf, monthLabel } from "@/lib/payslipPdf";

export const Route = createFileRoute("/_authed/payslips")({
  ssr: false,
  head: () => ({ meta: [{ title: "Payslips · AASU" }] }),
  component: PayslipsPage,
});

function PayslipsPage() {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("all");
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    const result = await db.entities.Payslip.list("-created_date", 500);
    setRows(asList(result));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const years = useMemo(() => [...new Set(rows.map((row) => String(row.period_year)))].sort().reverse(), [rows]);

  const filtered = rows.filter((row) => {
    const term = query.trim().toLowerCase();
    const matchesTerm =
      !term ||
      String(row.employee_name || "").toLowerCase().includes(term) ||
      String(row.employee_code || "").toLowerCase().includes(term);
    const matchesYear = year === "all" || String(row.period_year) === year;
    return matchesTerm && matchesYear;
  });

  const exportCsv = () => {
    downloadCsv("aasu-payslips.csv", [
      ["Employee", "Employee ID", "Period", "Gross", "Deductions", "Net pay", "Status"],
      ...filtered.map((row) => [
        row.employee_name,
        row.employee_code,
        monthLabel(row.period_month, row.period_year),
        row.gross,
        row.total_deductions,
        row.net_pay,
        row.status,
      ]),
    ]);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Finance"
        title="Payslips"
        description="Generated payslips with PDF download. Visible to HR administrators only."
        meta={<span>{filtered.length} payslips</span>}
        actions={
          <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search employee or ID"
            className="h-9 bg-card pl-8 text-[12.5px]"
          />
        </div>
        <Select value={year} onValueChange={setYear}>
          <SelectTrigger className="h-9 w-[140px] bg-card text-[12.5px]"><SelectValue placeholder="Year" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All years</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={y}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {filtered.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Employee", "Period", "Gross", "Deductions", "Net pay", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id} className="hover:bg-secondary/40">
                  <TableCell>
                    <p className="text-[12.5px] font-medium">{row.employee_name}</p>
                    <p className="num text-[10.5px] text-muted-foreground">{row.employee_code || ""}</p>
                  </TableCell>
                  <TableCell className="num text-[11.5px]">{monthLabel(row.period_month, row.period_year)}</TableCell>
                  <TableCell className="num text-[11.5px]">{money(row.gross)}</TableCell>
                  <TableCell className="num text-[11.5px]">{money(row.total_deductions)}</TableCell>
                  <TableCell className="num text-[11.5px] font-semibold">{money(row.net_pay)}</TableCell>
                  <TableCell><StatusPill status={row.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="View payslip" onClick={() => setSelected(row)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Download payslip" onClick={() => downloadPayslipPdf(row)}>
                        <Download className="h-3.5 w-3.5" />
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
              icon={FileText}
              title={rows.length ? "No payslips match this filter" : "No payslips generated yet"}
              description={rows.length ? "Adjust the search term or year." : "Process a payroll month to generate payslips."}
            />
          </div>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={(value) => !value && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Payslip</DialogTitle>
            <DialogDescription>
              {selected ? `${selected.employee_name} · ${monthLabel(selected.period_month, selected.period_year)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <PayslipView payslip={selected} />
          <Button className="gap-1.5" onClick={() => selected && downloadPayslipPdf(selected)}>
            <Download className="h-3.5 w-3.5" /> Download PDF
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}