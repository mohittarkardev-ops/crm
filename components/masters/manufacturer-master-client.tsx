"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CustomSelect } from "@/components/ui/custom-select";
import { CONTROL } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { toast } from "@/components/ui/toaster";
import {
  exportMasterSheet,
  MasterBulkActions,
  useMasterSelection,
} from "@/components/masters/master-bulk-tools";
import {
  bulkDeleteMasterManufacturers,
  deleteMasterManufacturer,
  importMasterManufacturers,
  saveMasterManufacturer,
} from "@/lib/actions/masters";
import { cn } from "@/lib/cn";
import type { MasterManufacturerRow } from "@/lib/data/masters";

export function ManufacturerMasterClient({
  initialRows,
  canManage,
}: {
  initialRows: MasterManufacturerRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterManufacturerRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [catFilter, setCatFilter] = useState<"ALL" | "2W" | "4W" | "CW">("ALL");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterManufacturerRow | null>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<"2W" | "4W" | "CW">("4W");
  const [isPopular, setIsPopular] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (catFilter === "ALL" || r.category === catFilter) &&
        (!q || r.name.toLowerCase().includes(q)),
    );
  }, [rows, catFilter, query]);

  function openNew() {
    setEditing(null);
    setName("");
    setCategory(catFilter === "ALL" ? "4W" : catFilter);
    setIsPopular(false);
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(row: MasterManufacturerRow) {
    setEditing(row);
    setName(row.name);
    setCategory(row.category);
    setIsPopular(row.is_popular);
    setIsActive(row.is_active);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast("Manufacturer name is required.", "error");
      return;
    }
    setBusy(true);
    const res = await saveMasterManufacturer({
      id: editing?.id,
      name: name.trim(),
      category,
      is_popular: isPopular,
      is_active: isActive,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to save manufacturer.", "error");
      return;
    }
    toast(res.message ?? "Saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteMasterManufacturer(id);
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
    const ids = Array.from(sel.selectedIds);
    const res = await bulkDeleteMasterManufacturers(ids);
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete selected manufacturers.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted selected manufacturers.");
    router.refresh();
  }

  function handleExport() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(
      source.map((r) => ({
        name: r.name,
        category: r.category,
        is_popular: r.is_popular,
        is_active: r.is_active,
      })),
      "master-manufacturers",
      "Manufacturers",
    );
  }

  async function handleImportRows(json: Record<string, unknown>[]) {
    const res = await importMasterManufacturers(json);
    if (!res.ok) {
      toast(res.error ?? "Import failed.", "error");
      return;
    }
    toast(res.message ?? "Manufacturers imported.");
    router.refresh();
    return res;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Manufacturers</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Vehicle makes categorized by Two Wheeler (2W), Four Wheeler (4W), and Commercial (CW).
              </p>
            </div>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Category"
                options={[
                  { value: "ALL", label: "All" },
                  { value: "2W", label: "2W" },
                  { value: "4W", label: "4W" },
                  { value: "CW", label: "CW" },
                ]}
                value={catFilter}
                onChange={setCatFilter}
              />
              <MasterBulkActions
                canManage={canManage}
                selectedCount={sel.selectedIds.size}
                filteredCount={filtered.length}
                onSelectAllFiltered={sel.selectAllFiltered}
                onClearSelection={sel.clearSelection}
                onBulkDelete={handleBulkDelete}
                onExport={handleExport}
                onImportRows={handleImportRows}
                sampleFilename="manufacturers-sample"
                sampleRows={[
                  { Manufacturer: "MARUTI", Category: "4W", Active: "Yes" },
                  { Manufacturer: "HONDA", Category: "2W", Active: "Yes" },
                ]}
                deleting={bulkDeleting}
              />
              {canManage && (
                <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                  <Plus size={14} />
                  Add manufacturer
                </Button>
              )}
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search manufacturer…"
              className={cn(CONTROL, "h-9 pl-8 text-xs")}
            />
          </div>
          <span className="text-xs text-ink-muted tabular-nums">{filtered.length} manufacturers</span>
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
                      aria-label="Select all visible manufacturers"
                    />
                  </th>
                )}
                <th className="py-2.5 pr-4 font-medium w-12">#</th>
                <th className="py-2.5 pr-4 font-medium">Manufacturer name</th>
                <th className="py-2.5 pr-4 font-medium">Category</th>
                <th className="py-2.5 pr-4 font-medium">Priority</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.map((row, idx) => (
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
                  <td className="py-2.5 pr-4">
                    <Chip tone="neutral">{row.category}</Chip>
                  </td>
                  <td className="py-2.5 pr-4">
                    {row.is_popular ? <Chip tone="accent">Popular</Chip> : <span className="text-ink-faint">Standard</span>}
                  </td>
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
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </button>
                        <ConfirmButton
                          title="Delete manufacturer?"
                          ariaLabel="Delete manufacturer"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-negative transition-colors"
                          onConfirm={() => void handleDelete(row.id)}
                        >
                          <Trash2 size={14} />
                        </ConfirmButton>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                {editing ? "Edit manufacturer" : "Add manufacturer"}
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
                <span className="font-medium text-ink-muted">Manufacturer name *</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. MARUTI MOTOR LTD"
                  className={cn(CONTROL, "h-9")}
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Vehicle category *</span>
                <CustomSelect
                  value={category}
                  onChange={(v) => setCategory(v as "2W" | "4W" | "CW")}
                  options={[
                    { value: "2W", label: "Two Wheeler (2W)" },
                    { value: "4W", label: "Four Wheeler (4W)" },
                    { value: "CW", label: "Commercial (CW)" },
                  ]}
                />
              </div>

              <div className="flex items-center gap-5 pt-1">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={isPopular} onChange={(e) => setIsPopular(e.target.checked)} />
                  <span className="font-medium text-ink">Popular</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  <span className="font-medium text-ink">Active</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  {editing ? "Save changes" : "Add manufacturer"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
