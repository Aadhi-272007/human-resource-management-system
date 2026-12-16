import { db } from "@/lib/db";


import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import EmptyState from "@/components/aasu/EmptyState";
import { CalendarDays, RefreshCw } from "lucide-react";
import { logAudit } from "@/lib/audit";

export default function LeaveBalancesPanel({ balances, leaveTypes, employees, year, onChanged }) {
  const active = employees.filter((e) => e.employment_status !== "Inactive" && e.employment_status !== "Terminated");

  const initialise = async () => {
    const yearBalances = balances.filter((balance) => Number(balance.year) === Number(year));
    const existing = new Set(yearBalances.map((balance) => `${balance.employee}__${balance.leave_type}`));
    const rows = [];
    active.forEach((employee) => {
      leaveTypes
        .filter((type) => type.status !== "Inactive")
        .forEach((type) => {
          const key = `${employee.id}__${type.id}`;
          if (existing.has(key)) return;
          rows.push({
            employee: employee.id,
            employee_name: `${employee.first_name} ${employee.last_name}`,
            leave_type: type.id,
            leave_type_name: type.name,
            year: Number(year),
            allocated: Number(type.annual_quota) || 0,
            used: 0,
          });
        });
    });
    if (rows.length) {
      await db.entities.LeaveBalance.bulkCreate(rows);
      await logAudit({
        action: "Leave balances initialised",
        entity: "LeaveBalance",
        summary: `${rows.length} balance record(s) created for ${year}`,
      });
      await onChanged();
    }
  };

  const yearBalances = balances.filter((balance) => Number(balance.year) === Number(year));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-muted-foreground">
          Balances for {year}. Allocations come from each leave type's annual quota and update automatically on approval.
        </p>
        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-[12px]" onClick={initialise}>
          <RefreshCw className="h-3.5 w-3.5" /> Initialise balances
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {yearBalances.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Employee", "Leave type", "Allocated", "Used", "Remaining"].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {yearBalances.map((balance) => {
                const remaining = (Number(balance.allocated) || 0) - (Number(balance.used) || 0);
                return (
                  <TableRow key={balance.id}>
                    <TableCell className="text-[12.5px] font-medium">{balance.employee_name}</TableCell>
                    <TableCell className="text-[12px]">{balance.leave_type_name}</TableCell>
                    <TableCell className="num text-[12px]">{balance.allocated ?? 0}</TableCell>
                    <TableCell className="num text-[12px]">{balance.used ?? 0}</TableCell>
                    <TableCell className={`num text-[12px] font-semibold ${remaining <= 0 ? "text-danger" : ""}`}>
                      {remaining}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="p-4">
            <EmptyState
              compact
              icon={CalendarDays}
              title="No leave balances for this year"
              description="Initialise balances to allocate each active employee their leave quota."
              action={<Button size="sm" className="gap-1.5" onClick={initialise}><RefreshCw className="h-3.5 w-3.5" /> Initialise balances</Button>}
            />
          </div>
        )}
      </div>
    </div>
  );
}