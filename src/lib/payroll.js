import { toCents, fromCents } from "@/lib/format";

const pct = (cents, percent) => Math.round((cents * Math.round((Number(percent) || 0) * 100)) / 10000);

export function computePayslip({ structure, paidDays = 30, monthDays = 30 }) {
  const basic = toCents(structure?.basic);
  const hra = toCents(structure?.hra);
  const allowances = toCents(structure?.allowances);
  const bonus = toCents(structure?.bonus);
  const factorDays = Math.max(0, Math.min(Number(paidDays) || 0, Number(monthDays) || 0));
  const denominator = Number(monthDays) || 30;

  const proRate = (cents) => Math.round((cents * factorDays) / denominator);

  const pBasic = proRate(basic);
  const pHra = proRate(hra);
  const pAllow = proRate(allowances);
  const pBonus = proRate(bonus);
  const gross = pBasic + pHra + pAllow + pBonus;

  const pf = pct(pBasic, structure?.pf_percent);
  const professionalTax = toCents(structure?.professional_tax);
  const incomeTax = pct(gross, structure?.income_tax_percent);
  const totalDeductions = pf + professionalTax + incomeTax;
  const net = gross - totalDeductions;

  return {
    basic: fromCents(pBasic),
    hra: fromCents(pHra),
    allowances: fromCents(pAllow),
    bonus: fromCents(pBonus),
    gross: fromCents(gross),
    pf: fromCents(pf),
    professional_tax: fromCents(professionalTax),
    income_tax: fromCents(incomeTax),
    total_deductions: fromCents(totalDeductions),
    net_pay: fromCents(net),
    paid_days: factorDays,
    loss_of_pay_days: Math.max(0, denominator - factorDays),
  };
}

export function sumField(rows, field) {
  const total = rows.reduce((acc, row) => acc + toCents(row[field]), 0);
  return fromCents(total);
}