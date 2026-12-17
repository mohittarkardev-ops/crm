"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CONTROL } from "@/components/ui/field";
import { toast } from "@/components/ui/toaster";
import { bulkDeleteMasterLookups, deleteMasterLookup, saveMasterLookup } from "@/lib/actions/masters";
import { exportMasterSheet, MasterBulkActions, useMasterSelection } from "@/components/masters/master-bulk-tools";
import { cn } from "@/lib/cn";
import type { MasterLookupRow, MasterLookupSlug, MasterLookupType } from "@/lib/data/masters";

const TYPE_TO_SLUG: Record<MasterLookupType, MasterLookupSlug> = {
  fuel_type: "fuel-type",
  gst: "gst",
  discount: "discount",
  addon: "addon",
  policy_coverage: "policy-coverage",
  ncb: "ncb",
  motor_policy_type: "policy-type",
  insurance_type: "insurance-type",
  lead_status: "status",
};

export function LookupMasterClient({
  masterType,
  title,
  singular,
  description,
  hasNumeric,
  numericLabel,
  placeholderName,
  initialRows,
  canManage,
}: {
  masterType: MasterLookupType;
  title: string;
  singular: string;
  description: string;
  hasNumeric?: boolean;
  numericLabel?: string;
  placeholderName?: string;
  initialRows: MasterLookupRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterLookupRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterLookupRow | null>(null);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [numericValue, setNumericValue] = useState("");
  const [sortOrder, setSortOrder] = useState("100");
  const [desc, setDesc] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.code ?? "").toLowerCase().includes(q) ||
        (r.description ?? "").toLowerCase().includes(q),
    );
  }, [rows, query]);

  function openNew() {
    setEditing(null);
    setName("");
    setCode("");
    setNumericValue("");
    setSortOrder("100");
    setDesc("");
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(row: MasterLookupRow) {
    setEditing(row);
    setName(row.name);
    setCode(row.code ?? "");
    setNumericValue(row.numeric_value !== null ? String(row.numeric_value) : "");
    setSortOrder(String(row.sort_order));
    setDesc(row.description ?? "");
    setIsActive(row.is_active);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast(`${singular} name is required.`, "error");
      return;
    }
    setBusy(true);
    const res = await saveMasterLookup({
      id: editing?.id,
      master_type: masterType,
      name: name.trim(),
      code: code.trim() || undefined,
      numeric_value: hasNumeric && numericValue.trim() !== "" ? Number(numericValue) : null,
      description: desc.trim() || undefined,
      sort_order: Number(sortOrder) || 100,
      is_active: isActive,
    });
    setBusy(false);

    if (!res.ok) {
      toast(res.error ?? "Failed to save.", "error");
      return;
    }
    toast(res.message ?? "Saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteMasterLookup(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "Deleted.");
  }

  const sel = useMasterSelection(filtered, filtered);

  async function handleBulkDelete() {
    setBulkDeleting(true);
    const res = await bulkDeleteMasterLookups(Array.from(sel.selectedIds), TYPE_TO_SLUG[masterType]);
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Bulk delete failed.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted.");
  }

  function handleExport() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(
      source.map((r) => ({
        Name: r.name,
        Code: r.code ?? "",
        ...(hasNumeric ? { [numericLabel ?? "Value"]: r.numeric_value ?? "" } : {}),
        Description: r.description ?? "",
        Active: r.is_active ? "Yes" : "No",
      })),
      `${TYPE_TO_SLUG[masterType]}-master`,
      title,
    );
    toast(`Exported ${source.length} ${title.toLowerCase()} record(s).`);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>{title}</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">{description}</p>
            </div>
          }
          action={
            canManage && (
              <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                <Plus size={14} />
                Add {singular}
              </Button>
            )
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${title.toLowerCase()}…`}
              className={cn(CONTROL, "h-9 pl-8 text-xs")}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <MasterBulkActions
              canManage={canManage}
              selectedCount={sel.selectedIds.size}
              filteredCount={filtered.length}
              onSelectAllFiltered={sel.selectAllFiltered}
              onClearSelection={sel.clearSelection}
              onBulkDelete={handleBulkDelete}
              onExport={handleExport}
              deleting={bulkDeleting}
            />
            <span className="text-xs text-ink-muted tabular-nums">
              {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-divider text-ink-muted">
                {canManage && (
                  <th className="py-2.5 pr-3 w-8">
                    <input
                      type="checkbox"
                      checked={sel.allVisibleSelected}
                      onChange={sel.toggleVisible}
                      aria-label="Select all visible"
                    />
                  </th>
                )}
                <th className="py-2.5 pr-4 font-medium w-12">#</th>
                <th className="py-2.5 pr-4 font-medium">Name</th>
                <th className="py-2.5 pr-4 font-medium">Code</th>
                {hasNumeric && <th className="py-2.5 pr-4 font-medium">{numericLabel ?? "Value"}</th>}
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={(hasNumeric ? 6 : 5) + (canManage ? 1 : 0)} className="py-8 text-center text-ink-muted">
                    No entries found.
                  </td>
                </tr>
              ) : (
                filtered.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-surface-muted/40 transition-colors">
                    {canManage && (
                      <td className="py-2.5 pr-3">
                        <input
                          type="checkbox"
                          checked={sel.selectedIds.has(row.id)}
                          onChange={() => sel.toggleOne(row.id)}
                          aria-label={`Select ${row.name}`}
                        />
                      </td>
                    )}
                    <td className="py-2.5 pr-4 tabular-nums text-ink-faint">{idx + 1}</td>
                    <td className="py-2.5 pr-4 font-semibold text-ink">{row.name}</td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-ink-muted">{row.code || "—"}</td>
                    {hasNumeric && (
                      <td className="py-2.5 pr-4 tabular-nums font-medium text-ink">
                        {row.numeric_value !== null ? row.numeric_value : "—"}
                      </td>
                    )}
                    <td className="py-2.5 pr-4">
                      <Chip tone={row.is_active ? "positive" : "neutral"}>
                        {row.is_active ? "Active" : "Inactive"}
                      </Chip>
                    </td>
                    {canManage && (
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors"
                            title="Edit"
                          >
                            <Pencil size={14} />
                          </button>
                          <ConfirmButton
                            title="Delete entry?"
                            ariaLabel="Delete entry"
                            className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-negative transition-colors"
                            onConfirm={() => void handleDelete(row.id)}
                          >
                            <Trash2 size={14} />
                          </ConfirmButton>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                {editing ? `Edit ${singular}` : `Add ${singular}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Name *</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={placeholderName}
                  className={cn(CONTROL, "h-9")}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Code</span>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="Optional code"
                    className={cn(CONTROL, "h-9 font-mono")}
                  />
                </label>

                {hasNumeric ? (
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">{numericLabel ?? "Numeric value"}</span>
                    <input
                      type="number"
                      step="any"
                      value={numericValue}
                      onChange={(e) => setNumericValue(e.target.value)}
                      placeholder="0"
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                ) : (
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Sort order</span>
                    <input
                      type="number"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Description</span>
                <input
                  type="text"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Optional note"
                  className={cn(CONTROL, "h-9")}
                />
              </label>

              <label className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span className="font-medium text-ink">Active in dropdowns</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  {editing ? "Save changes" : "Create"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
