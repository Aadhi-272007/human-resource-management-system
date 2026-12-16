import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Save, Settings as SettingsIcon, ShieldCheck, UserCog } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import { asList } from "@/lib/format";
import { useAuth } from "@/lib/AuthContext";
import { logAudit } from "@/lib/audit";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/settings")({
  ssr: false,
  head: () => ({ meta: [{ title: "Settings · AASU" }] }),
  component: SettingsPage,
});

const DEFAULTS = {
  company_name: "AASU",
  legal_name: "",
  currency: "INR",
  financial_year_start_month: 4,
  working_days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
  default_grace_minutes: 15,
  pf_percent: 0,
  professional_tax: 0,
  income_tax_percent: 0,
  annual_leave_quota: 0,
  payroll_approval_required: true,
  resume_max_mb: 10,
  document_expiry_alert_days: 60,
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function SettingsPage() {
  const { user } = useAuth();
  const [recordId, setRecordId] = useState(null);
  const [form, setForm] = useState(DEFAULTS);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const result = asList(await db.entities.AppSettings.list("-created_date", 5));
    if (result.length) {
      setRecordId(result[0].id);
      setForm({ ...DEFAULTS, ...result[0] });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      const payload = {
        ...form,
        financial_year_start_month: Number(form.financial_year_start_month) || 4,
        default_grace_minutes: Number(form.default_grace_minutes) || 0,
        pf_percent: Number(form.pf_percent) || 0,
        professional_tax: Number(form.professional_tax) || 0,
        income_tax_percent: Number(form.income_tax_percent) || 0,
        annual_leave_quota: Number(form.annual_leave_quota) || 0,
        resume_max_mb: Number(form.resume_max_mb) || 10,
        document_expiry_alert_days: Number(form.document_expiry_alert_days) || 60,
      };
      if (recordId) {
        await db.entities.AppSettings.update(recordId, payload);
      } else {
        const created = await db.entities.AppSettings.create(payload);
        setRecordId(created.id);
      }
      await logAudit({ action: "Configuration changed", entity: "AppSettings", summary: "Workspace settings updated" });
      setMessage("Settings saved.");
      await load();
    } catch (error) {
      setMessage(error?.message || "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="More"
        title="Settings"
        description="Workspace configuration, statutory defaults and payroll rules."
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={save} disabled={saving}>
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving…" : "Save settings"}
          </Button>
        }
      />

      {message && <p className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">{message}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Organisation" description="Shown on payslips and reports" icon={SettingsIcon}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Company name</Label>
              <Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Legal name</Label>
              <Input value={form.legal_name || ""} onChange={(e) => setForm({ ...form, legal_name: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Currency</Label>
              <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Financial year starts (month)</Label>
              <Input type="number" min="1" max="12" value={form.financial_year_start_month} onChange={(e) => setForm({ ...form, financial_year_start_month: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Default grace period (minutes)</Label>
              <Input type="number" value={form.default_grace_minutes} onChange={(e) => setForm({ ...form, default_grace_minutes: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Working days</Label>
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((day) => {
                  const active = (form.working_days || []).includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          working_days: active ? form.working_days.filter((d) => d !== day) : [...(form.working_days || []), day],
                        })
                      }
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground",
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Statutory defaults" description="Rates applied when a structure leaves a field blank" icon={ShieldCheck}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Provident fund %</Label>
              <Input type="number" value={form.pf_percent} onChange={(e) => setForm({ ...form, pf_percent: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Professional tax</Label>
              <Input type="number" value={form.professional_tax} onChange={(e) => setForm({ ...form, professional_tax: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Income tax %</Label>
              <Input type="number" value={form.income_tax_percent} onChange={(e) => setForm({ ...form, income_tax_percent: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Annual leave quota</Label>
              <Input type="number" value={form.annual_leave_quota} onChange={(e) => setForm({ ...form, annual_leave_quota: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Resume size limit (MB)</Label>
              <Input type="number" value={form.resume_max_mb} onChange={(e) => setForm({ ...form, resume_max_mb: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Document alert window (days)</Label>
              <Input type="number" value={form.document_expiry_alert_days} onChange={(e) => setForm({ ...form, document_expiry_alert_days: e.target.value })} />
            </div>
            <div className="flex items-center justify-between sm:col-span-2">
              <span className="text-[12px]">Require approval before payroll is marked paid</span>
              <Switch
                checked={!!form.payroll_approval_required}
                onCheckedChange={(value) => setForm({ ...form, payroll_approval_required: value })}
              />
            </div>
          </div>
          <p className="mt-3 rounded-lg bg-secondary/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Statutory rates are not assumed by the platform. Enter the rates that apply to your organisation; nothing is calculated until you do.
          </p>
        </SectionCard>

        <SectionCard title="Your account" icon={UserCog}>
          <div className="space-y-1 text-[12.5px]">
            <div className="flex justify-between border-b border-border py-1.5">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium">{user?.full_name || "—"}</span>
            </div>
            <div className="flex justify-between border-b border-border py-1.5">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{user?.email || "—"}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-muted-foreground">Role</span>
              <span className="font-medium capitalize">{user?.role || "member"}</span>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Access is controlled by the platform's workspace sign-in. Every HR module, including payroll and private documents, is restricted to
            administrators of this workspace.
          </p>
        </SectionCard>

        <SectionCard title="About AASU">
          <p className="text-[12px] leading-relaxed text-foreground/80">
            AASU is a workforce intelligence platform for IT services organisations: people, attendance, leave, payroll, recruitment,
            performance and documents in one system, with deterministic scoring and an append-only audit trail.
          </p>
          <p className="mt-3 font-heading text-[10px] font-bold uppercase tracking-[0.16em] text-primary">People. Performance. Precision.</p>
        </SectionCard>
      </div>
    </div>
  );
}