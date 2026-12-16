import { db } from "@/lib/db";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isEmail, isPhone, nextCode } from "@/lib/format";
import { logAudit, pushNotification } from "@/lib/audit";

const EMPTY = {
  employee_code: "",
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  address: "",
  date_of_birth: "",
  gender: "",
  department: "",
  designation: "",
  reporting_manager: "",
  location: "",
  shift: "",
  salary_structure: "",
  employment_type: "Full-time",
  employment_status: "Active",
  joining_date: "",
  exit_date: "",
  emergency_contact_name: "",
  emergency_contact_relation: "",
  emergency_contact_phone: "",
  skills: "",
  notes: "",
  education: [],
  work_experience: [],
};

function Field({ label, children, className }) {
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

export default function EmployeeForm({ open, onOpenChange, employee, options, existing, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (employee) {
      setForm({
        ...EMPTY,
        ...employee,
        skills: (employee.skills || []).join(", "),
        education: employee.education || [],
        work_experience: employee.work_experience || [],
      });
    } else {
      setForm({
        ...EMPTY,
        employee_code: nextCode("AASU-", existing.map((e) => e.employee_code)),
      });
    }
  }, [open, employee]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const updateRow = (key, index, patch) =>
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }));

  const addRow = (key, row) => setForm((prev) => ({ ...prev, [key]: [...prev[key], row] }));
  const removeRow = (key, index) =>
    setForm((prev) => ({ ...prev, [key]: prev[key].filter((_, i) => i !== index) }));

  const save = async () => {
    setError("");
    const email = form.email.trim().toLowerCase();
    if (!form.first_name.trim() || !form.last_name.trim() || !email) {
      setError("First name, last name and email are required.");
      return;
    }
    if (!isEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (form.phone && !isPhone(form.phone)) {
      setError("Enter a valid phone number.");
      return;
    }
    const duplicate = existing.find(
      (row) =>
        row.id !== employee?.id &&
        (String(row.email || "").toLowerCase() === email ||
          (form.employee_code && row.employee_code === form.employee_code)),
    );
    if (duplicate) {
      setError(`Duplicate record: ${duplicate.first_name} ${duplicate.last_name} already uses this email or employee code.`);
      return;
    }

    const payload = {
      ...form,
      email,
      employee_code: form.employee_code.trim(),
      skills: form.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      education: form.education.filter((row) => row.degree || row.institution),
      work_experience: form.work_experience.filter((row) => row.company || row.title),
    };

    setSaving(true);
    try {
      if (employee) {
        await db.entities.Employee.update(employee.id, payload);
        await logAudit({
          action: "Employee updated",
          entity: "Employee",
          entity_id: employee.id,
          summary: `${payload.first_name} ${payload.last_name} record updated`,
        });
      } else {
        const created = await db.entities.Employee.create(payload);
        await logAudit({
          action: "Employee created",
          entity: "Employee",
          entity_id: created.id,
          summary: `${payload.first_name} ${payload.last_name} joined as ${payload.employment_type}`,
        });
        await pushNotification({
          title: "New employee added",
          message: `${payload.first_name} ${payload.last_name} was added to the directory.`,
          type: "Onboarding",
          link: "/employees",
        });
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || "Could not save the employee record.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{employee ? "Edit employee" : "Add employee"}</DialogTitle>
          <DialogDescription>
            {employee
              ? "Update the employee record. Changes are written to the audit log."
              : "Create a new employee record. Only real people you employ should be added."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Employee code">
            <Input value={form.employee_code} onChange={(e) => set("employee_code", e.target.value)} className="num" />
          </Field>
          <Field label="Employment type">
            <Select value={form.employment_type} onValueChange={(v) => set("employment_type", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Full-time", "Part-time", "Contract", "Intern", "Consultant"].map((v) => (
                  <SelectItem key={v} value={v}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="First name">
            <Input value={form.first_name} onChange={(e) => set("first_name", e.target.value)} />
          </Field>
          <Field label="Last name">
            <Input value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+91" />
          </Field>
          <Field label="Department">
            <Select value={form.department || "none"} onValueChange={(v) => set("department", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not assigned</SelectItem>
                {options.departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Designation">
            <Select value={form.designation || "none"} onValueChange={(v) => set("designation", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Select designation" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not assigned</SelectItem>
                {options.designations.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Reporting manager">
            <Select
              value={form.reporting_manager || "none"}
              onValueChange={(v) => set("reporting_manager", v === "none" ? "" : v)}
            >
              <SelectTrigger><SelectValue placeholder="Select manager" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No manager</SelectItem>
                {existing
                  .filter((e) => e.id !== employee?.id)
                  .map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Work location">
            <Select value={form.location || "none"} onValueChange={(v) => set("location", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Select location" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not assigned</SelectItem>
                {options.locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Shift">
            <Select value={form.shift || "none"} onValueChange={(v) => set("shift", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Select shift" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not assigned</SelectItem>
                {options.shifts.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Salary structure">
            <Select
              value={form.salary_structure || "none"}
              onValueChange={(v) => set("salary_structure", v === "none" ? "" : v)}
            >
              <SelectTrigger><SelectValue placeholder="Select structure" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not assigned</SelectItem>
                {options.salaryStructures.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Joining date">
            <Input type="date" value={form.joining_date || ""} onChange={(e) => set("joining_date", e.target.value)} />
          </Field>
          <Field label="Employment status">
            <Select value={form.employment_status} onValueChange={(v) => set("employment_status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Active", "Probation", "On Leave", "Inactive", "Terminated"].map((v) => (
                  <SelectItem key={v} value={v}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Date of birth">
            <Input type="date" value={form.date_of_birth || ""} onChange={(e) => set("date_of_birth", e.target.value)} />
          </Field>
          <Field label="Gender (optional)">
            <Select value={form.gender || "none"} onValueChange={(v) => set("gender", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Not specified" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not specified</SelectItem>
                {["Male", "Female", "Other", "Prefer not to say"].map((v) => (
                  <SelectItem key={v} value={v}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Emergency contact" className="sm:col-span-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                value={form.emergency_contact_name}
                onChange={(e) => set("emergency_contact_name", e.target.value)}
                placeholder="Name"
              />
              <Input
                value={form.emergency_contact_relation}
                onChange={(e) => set("emergency_contact_relation", e.target.value)}
                placeholder="Relation"
              />
              <Input
                value={form.emergency_contact_phone}
                onChange={(e) => set("emergency_contact_phone", e.target.value)}
                placeholder="Phone"
              />
            </div>
          </Field>
          <Field label="Skills (comma separated)" className="sm:col-span-2">
            <Input
              value={form.skills}
              onChange={(e) => set("skills", e.target.value)}
              placeholder="React, Node.js, AWS, SQL"
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <Textarea rows={2} value={form.address} onChange={(e) => set("address", e.target.value)} />
          </Field>

          <div className="sm:col-span-2">
            <div className="mb-2 flex items-center justify-between">
              <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Education
              </Label>
              <Button type="button" variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => addRow("education", {})}>
                <Plus className="h-3 w-3" /> Add
              </Button>
            </div>
            <div className="space-y-2">
              {form.education.map((row, index) => (
                <div key={index} className="grid grid-cols-1 gap-2 rounded-lg border border-border p-2 sm:grid-cols-[1fr_1fr_80px_28px]">
                  <Input placeholder="Degree" value={row.degree || ""} onChange={(e) => updateRow("education", index, { degree: e.target.value })} />
                  <Input placeholder="Institution" value={row.institution || ""} onChange={(e) => updateRow("education", index, { institution: e.target.value })} />
                  <Input placeholder="Year" value={row.graduation_year || ""} onChange={(e) => updateRow("education", index, { graduation_year: e.target.value })} />
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-7" onClick={() => removeRow("education", index)} aria-label="Remove education row">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
              {!form.education.length && <p className="text-[11px] text-muted-foreground">No education recorded.</p>}
            </div>
          </div>

          <div className="sm:col-span-2">
            <div className="mb-2 flex items-center justify-between">
              <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Work experience
              </Label>
              <Button type="button" variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => addRow("work_experience", {})}>
                <Plus className="h-3 w-3" /> Add
              </Button>
            </div>
            <div className="space-y-2">
              {form.work_experience.map((row, index) => (
                <div key={index} className="grid grid-cols-1 gap-2 rounded-lg border border-border p-2 sm:grid-cols-[1fr_1fr_28px]">
                  <Input placeholder="Company" value={row.company || ""} onChange={(e) => updateRow("work_experience", index, { company: e.target.value })} />
                  <Input placeholder="Job title" value={row.title || ""} onChange={(e) => updateRow("work_experience", index, { title: e.target.value })} />
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-7" onClick={() => removeRow("work_experience", index)} aria-label="Remove experience row">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
              {!form.work_experience.length && <p className="text-[11px] text-muted-foreground">No prior experience recorded.</p>}
            </div>
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : employee ? "Save changes" : "Create employee"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}