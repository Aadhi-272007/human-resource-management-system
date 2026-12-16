import { money } from "@/lib/format";
import { monthLabel } from "@/lib/payslipPdf";

function Line({ label, value, strong }) {
  return (
    <div className={`flex items-center justify-between border-b border-border py-1.5 text-[12px] ${strong ? "font-semibold" : ""}`}>
      <span className={strong ? "text-foreground" : "text-muted-foreground"}>{label}</span>
      <span className="num">{money(value)}</span>
    </div>
  );
}

export default function PayslipView({ payslip }) {
  if (!payslip) return null;
  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-primary px-4 py-3 text-primary-foreground">
        <p className="font-heading text-sm font-bold tracking-[0.16em]">AASU ENTERPRISE</p>
        <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] opacity-80">People. Performance. Precision.</p>
        <p className="mt-2 text-[11px] opacity-90">
          Payslip · {monthLabel(payslip.period_month, payslip.period_year)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[12px]">
        <div className="flex justify-between"><span className="text-muted-foreground">Employee</span><span className="font-medium">{payslip.employee_name}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Employee ID</span><span className="num">{payslip.employee_code || "—"}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Department</span><span>{payslip.department || "—"}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Paid days</span><span className="num">{payslip.paid_days ?? 0}</span></div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Earnings</p>
          <Line label="Basic salary" value={payslip.basic} />
          <Line label="House rent allowance" value={payslip.hra} />
          <Line label="Allowances" value={payslip.allowances} />
          <Line label="Bonus" value={payslip.bonus} />
          <Line label="Gross" value={payslip.gross} strong />
        </div>
        <div>
          <p className="mb-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Deductions</p>
          <Line label="Provident fund" value={payslip.pf} />
          <Line label="Professional tax" value={payslip.professional_tax} />
          <Line label="Income tax" value={payslip.income_tax} />
          <Line label="Other deductions" value={payslip.other_deductions} />
          <Line label="Total deductions" value={payslip.total_deductions} strong />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg bg-accent/40 px-4 py-3">
        <span className="font-heading text-[12px] font-bold uppercase tracking-[0.12em]">Net pay</span>
        <span className="num text-[18px] font-bold">{money(payslip.net_pay)}</span>
      </div>
    </div>
  );
}