import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";

import { asList } from "@/lib/format";

const EMPTY = {
  employees: [],
  departments: [],
  leaveRequests: [],
  corrections: [],
  jobOpenings: [],
  applications: [],
  attendance: [],
  interviews: [],
  holidays: [],
  documents: [],
  auditLogs: [],
  loading: true,
};

const PERIOD_DAYS = { this_month: 30, last_3_months: 90, this_quarter: 90, this_year: 365 };
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STAGES = ["Applied", "Resume Analysis", "Screening", "Shortlisted", "Interview", "Selected", "Offered", "Hired", "Rejected"];

const dayDiff = (iso) => Math.round((Date.now() - new Date(iso).getTime()) / 86400000);

export default function useDashboardData(period = "this_month") {
  const [state, setState] = useState(EMPTY);

  const load = useCallback(async () => {
    const [employees, departments, leaveRequests, corrections, jobOpenings, applications, attendance, interviews, holidays, documents, auditLogs] =
      await Promise.all([
        db.entities.Employee.list("-created_date", 500),
        db.entities.Department.list("-created_date", 200),
        db.entities.LeaveRequest.list("-created_date", 300),
        db.entities.AttendanceCorrection.list("-created_date", 100),
        db.entities.JobOpening.list("-created_date", 200),
        db.entities.Application.list("-created_date", 500),
        db.entities.Attendance.list("-date", 500),
        db.entities.Interview.list("scheduled_at", 200),
        db.entities.Holiday.list("date", 200),
        db.entities.EmployeeDocument.list("-created_date", 200),
        db.entities.AuditLog.list("-created_date", 20),
      ]);

    setState({
      employees: asList(employees),
      departments: asList(departments),
      leaveRequests: asList(leaveRequests),
      corrections: asList(corrections),
      jobOpenings: asList(jobOpenings),
      applications: asList(applications),
      attendance: asList(attendance),
      interviews: asList(interviews),
      holidays: asList(holidays),
      documents: asList(documents),
      auditLogs: asList(auditLogs),
      loading: false,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const data = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const active = state.employees.filter((employee) => employee.employment_status === "Active");
    const onLeave = state.employees.filter(
      (employee) =>
        employee.employment_status === "On Leave" ||
        state.leaveRequests.some(
          (request) =>
            request.employee === employee.id &&
            request.status === "Approved" &&
            request.start_date <= today &&
            request.end_date >= today,
        ),
    );

    const periodDays = PERIOD_DAYS[period] || 30;
    const newJoiners = state.employees.filter(
      (employee) => employee.joining_date && dayDiff(employee.joining_date) <= periodDays && dayDiff(employee.joining_date) >= 0,
    ).length;

    const openPositions = state.jobOpenings
      .filter((job) => job.status === "Open")
      .reduce((sum, job) => sum + (Number(job.openings) || 1), 0);

    const growth = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - (5 - index));
      const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString().slice(0, 10);
      const count = state.employees.filter(
        (employee) => employee.joining_date && employee.joining_date <= monthEnd,
      ).length;
      return { label: MONTH_LABELS[date.getMonth()], value: count };
    });

    const departmentSplit = state.departments
      .map((dept) => ({
        name: dept.name,
        value: active.filter((employee) => employee.department === dept.id).length,
      }))
      .filter((row) => row.value > 0);

    const lastSeven = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      const iso = date.toISOString().slice(0, 10);
      return {
        label: `${date.getDate()}/${date.getMonth() + 1}`,
        value: state.attendance.filter((row) => row.date === iso && ["Present", "Late", "Remote"].includes(row.status)).length,
      };
    });

    const pipeline = STAGES.filter((stage) => stage !== "Rejected").map((stage) => ({
      label: stage,
      count: state.applications.filter((app) => app.stage === stage).length,
    }));

    const approvals = [
      ...state.leaveRequests
        .filter((request) => request.status === "Pending")
        .map((request) => ({
          id: `leave-${request.id}`,
          title: `${request.employee_name} · ${request.leave_type_name}`,
          meta: `${request.days} day(s) from ${request.start_date}`,
          kind: "Leave",
        })),
      ...state.corrections
        .filter((correction) => correction.status === "Pending")
        .map((correction) => ({
          id: `correction-${correction.id}`,
          title: `${correction.employee_name} · attendance correction`,
          meta: correction.date,
          kind: "Attendance",
        })),
    ].slice(0, 6);

    const activities = state.auditLogs.slice(0, 6).map((log) => ({
      id: log.id,
      action: log.action,
      summary: log.summary,
      actor: log.actor_name || log.actor_email,
      time: new Date(log.created_date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }),
    }));

    const now = Date.now();
    const interviews = state.interviews
      .filter((row) => row.status === "Scheduled" && new Date(row.scheduled_at).getTime() >= now)
      .slice(0, 5)
      .map((row) => ({
        id: row.id,
        candidate: row.candidate_name,
        role: row.job_title || row.round,
        when: new Date(row.scheduled_at).toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "UTC",
        }),
      }));

    const holidays = state.holidays
      .filter((row) => row.date >= today)
      .slice(0, 5)
      .map((row) => ({ id: row.id, name: row.name, date: row.date, type: row.holiday_type }));

    const documents = state.documents
      .filter((doc) => {
        if (!doc.expiry_date) return false;
        const days = Math.round((new Date(doc.expiry_date).getTime() - now) / 86400000);
        return days <= 60;
      })
      .sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date)))
      .slice(0, 5)
      .map((doc) => ({ id: doc.id, title: doc.title, employee: doc.employee_name, expiry: doc.expiry_date }));

    const insights = [];
    if (!state.employees.length) {
      insights.push("No employees recorded yet. Add your first employee or import a CSV to activate workforce metrics.");
    } else {
      insights.push(`${active.length} of ${state.employees.length} employees are active; ${onLeave.length} are on leave today.`);
      const unassigned = active.filter((employee) => !employee.department).length;
      if (unassigned) insights.push(`${unassigned} active employee(s) have no department assigned, which affects department reporting.`);
      const withoutStructure = active.filter((employee) => !employee.salary_structure).length;
      if (withoutStructure) insights.push(`${withoutStructure} active employee(s) have no salary structure, so they are excluded from payroll runs.`);
      if (state.leaveRequests.filter((request) => request.status === "Pending").length) {
        insights.push(`${state.leaveRequests.filter((request) => request.status === "Pending").length} leave request(s) are waiting for approval.`);
      }
      if (documents.length) insights.push(`${documents.length} document(s) expire within 60 days.`);
      if (!state.jobOpenings.length) insights.push("No job openings exist yet, so the recruitment pipeline has no intake.");
    }

    return {
      metrics: {
        total: state.employees.length,
        active: active.length,
        inactive: state.employees.filter((employee) => ["Inactive", "Terminated"].includes(employee.employment_status)).length,
        onLeave: onLeave.length,
        openPositions,
        pendingLeave: state.leaveRequests.filter((request) => request.status === "Pending").length,
        newJoiners,
      },
      growth,
      departments: departmentSplit,
      attendance: lastSeven,
      pipeline,
      approvals,
      activities,
      interviews,
      holidays,
      documents,
      insights,
    };
  }, [state, period]);

  return { data, loading: state.loading, reload: load };
}