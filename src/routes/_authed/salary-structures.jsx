import { db } from "@/lib/db";

import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Layers, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import { asList, money } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/_authed/salary-structures")({
  ssr: false,
  validateSearch: (search) => ({ new: search.new || undefined }),
  head: () => ({ meta: [{ title: "Salary Structures · AASU" }] }),
  component: SalaryStructuresPage,
});

const EMPTY = {
  name: "",
  code: "",
  description: "",
  basic: 0,
  hra: 0,
  allowances: 0,
  bonus: 0,
  pf_percent: 0,
  professional_tax: 0,
  income_tax_percent: 0,
  currency: "INR",
  status: "Active",
};

function SalaryStructuresPage() {
  const search = Route.useSearch();
  const [rows, setRows] = useState([]);
  const [formOpen, setFormOpen] = useState(search.new === "1");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = async () => {
    const result = await db.entities.SalaryStructure.list("-created_date", 100);
    setRows(asList(result));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setError("");
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({ ...EMPTY, ...row });
    setError("");
    setFormOpen(true);
  };

  const save = async () => {
    setError("");
    if (!form.name.trim()) {
      setError("Structure name is required.");
      return;
    }
    const numbers = ["basic", "hra", "allowances", "bonus", "pf_percent", "professional_tax", "income_tax_percent"];
    if (numbers.some((key) => Number(form[key]) < 0)) {
      setError("Amounts and percentages cannot be negative.");
      return;
    }
    if (Number(form.basic) <= 0) {
      setError("Basic salary must be greater than zero.");
      return;
    }
    if (rows.some((row) => row.id !== editing?.id && row.name.trim().toLowerCase() === form.name.trim().toLowerCase())) {
      setError("A structure with this name already exists.");
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form };
      numbers.forEach((key) => {
        payload[key] = Number(form[key]) || 0;
      });
      if (editing) {
        await db.entities.SalaryStructure.update(editing.id, payload);
        await logAudit({ action: "Salary structure updated", entity: "SalaryStructure", entity_id: editing.id, summary: `${form.name} updated` });
      } else {
        const created = await db.entities.SalaryStructure.create(payload);
        await logAudit({ action: "Salary structure created", entity: "SalaryStructure", entity_id: created.id, summary: `${form.name} created` });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err?.message || "Could not save the salary structure.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    await db.entities.SalaryStructure.delete(confirm.id);
    await logAudit({ action: "Salary structure deleted", entity: "SalaryStructure", entity_id: confirm.id, summary: `${confirm.name} deleted` });
    setConfirm(null);
    await load();
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="Finance"
        title="Salary Structures"
        description="Pay components and statutory rates. Deduction percentages are configurable; no rates are assumed."
        meta={<span>{rows.length} structures</span>}
        actions={
          <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> Create structure
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Structure", "Basic", "HRA", "Allowances", "Bonus", "PF %", "Prof. tax", "Income tax %", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id} className="hover:bg-secondary/40">
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Layers className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-[12.5px] font-semibold">{row.name}</p>
                        {row.code && <p className="num text-[10.5px] text-muted-foreground">{row.code}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="num text-[11.5px]">{money(row.basic)}</TableCell>
                  <TableCell className="num text-[11.5px]">{money(row.hra)}</TableCell>
                  <TableCell className="num text-[11.5px]">{money(row.allowances)}</TableCell>
                  <TableCell className="num text-[11.5px]">{money(row.bonus)}</TableCell>
                  <TableCell className="num text-[11.5px]">{row.pf_percent || 0}%</TableCell>
                  <TableCell className="num text-[11.5px]">{money(row.professional_tax)}</TableCell>
                  <TableCell className="num text-[11.5px]">{row.income_tax_percent || 0}%</TableCell>
                  <TableCell><StatusPill status={row.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit structure" onClick={() => openEdit(row)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete structure" onClick={() => setConfirm(row)}>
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
              icon={Layers}
              title="No salary structures yet"
              description="Define pay components and statutory rates before processing payroll."
              action={<Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Create structure</Button>}
            />
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit salary structure" : "Create salary structure"}</DialogTitle>
            <DialogDescription>
              Amounts are monthly. Provident fund is a percentage of basic; income tax is a percentage of gross. Set the rates your organisation uses.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Engineering — Band 3" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Code</Label>
              <Input value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} className="num" />
            </div>
            {[
              ["basic", "Basic salary"],
              ["hra", "HRA"],
              ["allowances", "Allowances"],
              ["bonus", "Bonus"],
              ["pf_percent", "PF % of basic"],
              ["professional_tax", "Professional tax"],
              ["income_tax_percent", "Income tax % of gross"],
            ].map(([key, label]) => (
              <div key={key}>
                <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Currency</Label>
              <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Description</Label>
              <Textarea rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create structure"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete salary structure"
        description={`${confirm?.name} will be removed. Employees assigned to it will need a new structure before payroll runs.`}
        confirmLabel="Delete structure"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}