import { jsPDF } from "jspdf";
import { money } from "@/lib/format";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function downloadPayslipPdf(payslip, companyName = "AASU") {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const period = `${MONTHS[(payslip.period_month || 1) - 1]} ${payslip.period_year}`;

  doc.setFillColor(36, 91, 74);
  doc.rect(0, 0, 595, 78, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(companyName.toUpperCase(), 40, 40);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("PEOPLE. PERFORMANCE. PRECISION.", 40, 56);
  doc.text(`Payslip · ${period}`, 555, 40, { align: "right" });

  doc.setTextColor(23, 33, 27);
  doc.setFontSize(10);
  let y = 110;
  const left = 40;
  const right = 320;

  const row = (label, value, x, yy) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 130, 122);
    doc.text(label, x, yy);
    doc.setTextColor(23, 33, 27);
    doc.setFont("helvetica", "bold");
    doc.text(String(value || "—"), x + 130, yy);
  };

  row("Employee", payslip.employee_name, left, y);
  row("Employee ID", payslip.employee_code, right, y);
  y += 18;
  row("Department", payslip.department, left, y);
  row("Period", period, right, y);
  y += 18;
  row("Paid days", payslip.paid_days, left, y);
  row("Loss of pay", payslip.loss_of_pay_days, right, y);

  y += 30;
  doc.setDrawColor(221, 228, 220);
  doc.line(left, y, 555, y);
  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Earnings", left, y);
  doc.text("Deductions", right, y);
  y += 16;

  const earnings = [
    ["Basic salary", payslip.basic],
    ["House rent allowance", payslip.hra],
    ["Allowances", payslip.allowances],
    ["Bonus", payslip.bonus],
  ];
  const deductions = [
    ["Provident fund", payslip.pf],
    ["Professional tax", payslip.professional_tax],
    ["Income tax", payslip.income_tax],
    ["Other deductions", payslip.other_deductions],
  ];

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const startY = y;
  earnings.forEach(([label, value], index) => {
    doc.setTextColor(120, 130, 122);
    doc.text(label, left, y + index * 16);
    doc.setTextColor(23, 33, 27);
    doc.text(money(value), left + 200, y + index * 16, { align: "right" });
  });
  deductions.forEach(([label, value], index) => {
    doc.setTextColor(120, 130, 122);
    doc.text(label, right, y + index * 16);
    doc.setTextColor(23, 33, 27);
    doc.text(money(value), right + 200, y + index * 16, { align: "right" });
  });

  y = startY + Math.max(earnings.length, deductions.length) * 16 + 10;
  doc.setDrawColor(221, 228, 220);
  doc.line(left, y, 555, y);
  y += 18;

  doc.setFont("helvetica", "bold");
  doc.text("Gross", left, y);
  doc.text(money(payslip.gross), left + 200, y, { align: "right" });
  doc.text("Total deductions", right, y);
  doc.text(money(payslip.total_deductions), right + 200, y, { align: "right" });

  y += 28;
  doc.setFillColor(197, 232, 108);
  doc.rect(left, y - 14, 515, 30, "F");
  doc.setTextColor(23, 33, 27);
  doc.setFontSize(12);
  doc.text("NET PAY", left + 12, y + 6);
  doc.text(money(payslip.net_pay), 543, y + 6, { align: "right" });

  y += 56;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(120, 130, 122);
  doc.text(
    "This is a system-generated payslip from AASU. Statutory deductions follow the rates configured in the workspace.",
    left,
    y,
    { maxWidth: 515 },
  );

  doc.save(`payslip-${payslip.employee_code || "employee"}-${payslip.period_year}-${String(payslip.period_month).padStart(2, "0")}.pdf`);
}

export function monthLabel(month, year) {
  return `${MONTHS[(Number(month) || 1) - 1]} ${year}`;
}