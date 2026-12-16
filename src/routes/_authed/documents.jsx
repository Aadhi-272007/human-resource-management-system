import { db } from "@/lib/db";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Eye, FolderLock, Plus, Tags, Trash2, UploadCloud } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/aasu/PageHeader";
import SectionCard from "@/components/aasu/SectionCard";
import EmptyState from "@/components/aasu/EmptyState";
import StatusPill from "@/components/aasu/StatusPill";
import ConfirmDialog from "@/components/aasu/ConfirmDialog";
import useOrgOptions from "@/hooks/useOrgOptions";
import { asList, formatDate } from "@/lib/format";
import { inspectFile, MAX_FILE_MB, openPrivateFile, uploadPrivate } from "@/lib/files";
import { logAudit, pushNotification } from "@/lib/audit";

export const Route = createFileRoute("/_authed/documents")({
  ssr: false,
  head: () => ({ meta: [{ title: "Documents · AASU" }] }),
  component: DocumentsPage,
});

const ALERT_DAYS = 60;

function expiryStatus(expiry) {
  if (!expiry) return "No expiry";
  const days = Math.round((new Date(expiry).getTime() - Date.now()) / 86400000);
  if (days < 0) return "Expired";
  if (days <= ALERT_DAYS) return "Expiring";
  return "Valid";
}

function DocumentsPage() {
  const options = useOrgOptions();
  const [documents, setDocuments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [form, setForm] = useState({ employee: "", category: "", title: "", issue_date: "", expiry_date: "" });
  const [file, setFile] = useState(null);
  const [categoryForm, setCategoryForm] = useState({ name: "", requires_expiry: false });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    const [docRows, categoryRows] = await Promise.all([
      db.entities.EmployeeDocument.list("-created_date", 300),
      db.entities.DocumentCategory.list("-created_date", 100),
    ]);
    setDocuments(asList(docRows));
    setCategories(asList(categoryRows));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (filter === "expiring") return documents.filter((doc) => ["Expiring", "Expired"].includes(expiryStatus(doc.expiry_date)));
    if (filter === "confidential") return documents.filter((doc) => categories.find((c) => c.id === doc.category)?.confidential);
    return documents;
  }, [documents, filter, categories]);

  const upload = async () => {
    setError("");
    if (!form.title.trim() || !file) {
      setError("A document title and a file are required.");
      return;
    }
    const check = await inspectFile(file, ["pdf", "docx", "doc", "png", "jpg"]);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const employee = options.employees.find((e) => e.id === form.employee);
    const category = categories.find((c) => c.id === form.category);
    setSaving(true);
    try {
      const fileUri = await uploadPrivate(file);
      const existingVersions = documents.filter(
        (doc) => doc.employee === form.employee && doc.title.toLowerCase() === form.title.trim().toLowerCase(),
      ).length;
      await db.entities.EmployeeDocument.create({
        employee: form.employee,
        employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim(),
        category: form.category,
        category_name: category?.name || "",
        title: form.title.trim(),
        file_name: file.name,
        file_uri: fileUri,
        mime_type: check.mime,
        file_size: file.size,
        version: existingVersions + 1,
        issue_date: form.issue_date,
        expiry_date: form.expiry_date,
      });
      await logAudit({
        action: "Document uploaded",
        entity: "EmployeeDocument",
        summary: `${form.title} · ${employee?.first_name || ""} ${employee?.last_name || ""}`,
      });
      if (form.expiry_date && expiryStatus(form.expiry_date) !== "Valid") {
        await pushNotification({
          title: "Document expiry reminder",
          message: `${form.title} expires on ${formatDate(form.expiry_date)}.`,
          type: "Document",
          severity: "Warning",
          link: "/documents",
        });
      }
      setUploadOpen(false);
      setForm({ employee: "", category: "", title: "", issue_date: "", expiry_date: "" });
      setFile(null);
      await load();
    } catch (err) {
      setError(err?.message || "Could not upload the document.");
    } finally {
      setSaving(false);
    }
  };

  const addCategory = async () => {
    setError("");
    if (!categoryForm.name.trim()) {
      setError("Category name is required.");
      return;
    }
    await db.entities.DocumentCategory.create({ ...categoryForm, confidential: true, status: "Active" });
    await logAudit({ action: "Document category created", entity: "DocumentCategory", summary: categoryForm.name });
    setCategoryForm({ name: "", requires_expiry: false });
    setCategoryOpen(false);
    await load();
  };

  const remove = async () => {
    await db.entities.EmployeeDocument.delete(confirm.id);
    await logAudit({ action: "Document deleted", entity: "EmployeeDocument", entity_id: confirm.id, summary: confirm.title });
    setConfirm(null);
    await load();
  };

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        eyebrow="More"
        title="Documents"
        description="Contracts, certificates and identity documents in private storage with expiry tracking."
        meta={<span>{documents.length} documents · {documents.filter((d) => ["Expiring", "Expired"].includes(expiryStatus(d.expiry_date))).length} need attention</span>}
        actions={
          <>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setError(""); setCategoryOpen(true); }}>
              <Tags className="h-3.5 w-3.5" /> Categories
            </Button>
            <Button size="sm" className="h-9 gap-1.5 text-[12.5px]" onClick={() => { setError(""); setUploadOpen(true); }}>
              <Plus className="h-3.5 w-3.5" /> Upload document
            </Button>
          </>
        }
      />

      <div className="flex items-center gap-2">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="h-9 w-[190px] bg-card text-[12.5px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All documents</SelectItem>
            <SelectItem value="expiring">Expiring or expired</SelectItem>
            <SelectItem value="confidential">Confidential only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {filtered.length ? (
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                {["Document", "Employee", "Category", "Version", "Issued", "Expires", "Status", ""].map((h) => (
                  <TableHead key={h} className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((doc) => {
                const status = expiryStatus(doc.expiry_date);
                return (
                  <TableRow key={doc.id} className="hover:bg-secondary/40">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <FolderLock className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="max-w-[200px] truncate text-[12.5px] font-medium">{doc.title}</p>
                          <p className="max-w-[200px] truncate text-[10.5px] text-muted-foreground">{doc.file_name}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-[12px]">{doc.employee_name || "—"}</TableCell>
                    <TableCell className="text-[12px]">{doc.category_name || "—"}</TableCell>
                    <TableCell className="num text-[11.5px]">v{doc.version || 1}</TableCell>
                    <TableCell className="num text-[11px]">{formatDate(doc.issue_date)}</TableCell>
                    <TableCell className="num text-[11px]">{formatDate(doc.expiry_date)}</TableCell>
                    <TableCell><StatusPill status={status} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Open document" onClick={() => openPrivateFile(doc.file_uri)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-danger" aria-label="Delete document" onClick={() => setConfirm(doc)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={FolderLock}
              title={documents.length ? "No documents in this view" : "No documents uploaded"}
              description="Upload contracts, certificates and identity documents. Files are stored privately (no public link)."
              action={<Button size="sm" className="gap-1.5" onClick={() => setUploadOpen(true)}><UploadCloud className="h-3.5 w-3.5" /> Upload document</Button>}
            />
          </div>
        )}
      </div>

      <SectionCard title="Document categories" description="Categories group documents and flag expiry requirements" icon={Tags} bodyClassName="p-0">
        {categories.length ? (
          <ul className="divide-y divide-border">
            {categories.map((category) => (
              <li key={category.id} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <p className="text-[12.5px] font-medium">{category.name}</p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {category.requires_expiry ? "Expiry required" : "No expiry"} · {category.confidential ? "Confidential" : "Standard"}
                  </p>
                </div>
                <StatusPill status={category.status} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-4">
            <EmptyState compact icon={Tags} title="No categories yet" description="Add categories such as Contract, Certificate or Identity proof." />
          </div>
        )}
      </SectionCard>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Upload document</DialogTitle>
            <DialogDescription>
              Files are stored privately (no public link). PDF, DOC, DOCX, PNG or JPG up to {MAX_FILE_MB} MB; the content is validated, not just the extension.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Document title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Employment contract" />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Employee</Label>
              <Select value={form.employee || "none"} onValueChange={(v) => setForm({ ...form, employee: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not employee specific</SelectItem>
                  {options.employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Category</Label>
              <Select value={form.category || "none"} onValueChange={(v) => setForm({ ...form, category: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Uncategorised</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Issue date</Label>
              <Input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Expiry date</Label>
              <Input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">File</Label>
              <Input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </div>
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button onClick={upload} disabled={saving}>{saving ? "Uploading…" : "Upload document"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={categoryOpen} onOpenChange={setCategoryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Document categories</DialogTitle>
            <DialogDescription>Add a category to classify uploaded documents.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Category name</Label>
              <Input value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} placeholder="Contract" />
            </div>
            <label className="flex items-center gap-2 text-[12px]">
              <input
                type="checkbox"
                checked={categoryForm.requires_expiry}
                onChange={(e) => setCategoryForm({ ...categoryForm, requires_expiry: e.target.checked })}
              />
              Documents in this category have an expiry date
            </label>
            {categories.length > 0 && (
              <ul className="max-h-40 space-y-1 overflow-y-auto border-t border-border pt-2">
                {categories.map((category) => (
                  <li key={category.id} className="flex items-center justify-between text-[11.5px]">
                    <span>{category.name}</span>
                    <span className="text-muted-foreground">{category.requires_expiry ? "Expiry" : "No expiry"}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs font-medium text-danger" role="alert">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCategoryOpen(false)}>Close</Button>
            <Button onClick={addCategory}>Add category</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(value) => !value && setConfirm(null)}
        title="Delete document"
        description={`${confirm?.title} will be removed from the employee's records.`}
        confirmLabel="Delete document"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}