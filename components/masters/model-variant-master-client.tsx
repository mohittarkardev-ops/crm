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
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import {
  exportMasterSheet,
  MasterBulkActions,
  useMasterSelection,
} from "@/components/masters/master-bulk-tools";
import {
  bulkDeleteMasterModels,
  deleteMasterModelVariant,
  importMasterModels,
  saveMasterModelVariant,
} from "@/lib/actions/masters";
import { cn } from "@/lib/cn";
import type { MasterModelVariantRow } from "@/lib/data/masters";

export function ModelVariantMasterClient({
  initialRows,
  manufacturers,
  fuelTypes,
  canManage,
}: {
  initialRows: MasterModelVariantRow[];
  manufacturers: string[];
  fuelTypes: string[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterModelVariantRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [catFilter, setCatFilter] = useState<"ALL" | "2W" | "4W" | "CW">("ALL");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterModelVariantRow | null>(null);

  const [category, setCategory] = useState<"2W" | "4W" | "CW">("4W");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [variant, setVariant] = useState("");
  const [cc, setCc] = useState("");
  const [fuelType, setFuelType] = useState("");
  const [seating, setSeating] = useState("");
  const [bodyType, setBodyType] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  useEffect(() => {
    setPage(1);
  }, [catFilter, query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (catFilter === "ALL" || r.category === catFilter) &&
        (!q ||
          r.make.toLowerCase().includes(q) ||
          r.model.toLowerCase().includes(q) ||
          r.variant.toLowerCase().includes(q)),
    );
  }, [rows, catFilter, query]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  function openNew() {
    setEditing(null);
    setCategory(catFilter === "ALL" ? "4W" : catFilter);
    setMake(manufacturers[0] ?? "");
    setModel("");
    setVariant("");
    setCc("");
    setFuelType(fuelTypes[0] ?? "");
    setSeating("");
    setBodyType("");
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(row: MasterModelVariantRow) {
    setEditing(row);
    setCategory(row.category);
    setMake(row.make);
    setModel(row.model);
    setVariant(row.variant);
    setCc(row.cubic_capacity !== null ? String(row.cubic_capacity) : "");
    setFuelType(row.fuel_type ?? "");
    setSeating(row.seating_capacity !== null ? String(row.seating_capacity) : "");
    setBodyType(row.body_type ?? "");
    setIsActive(row.is_active);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!make.trim() || !model.trim()) {
      toast("Manufacturer and model are required.", "error");
      return;
    }
    setBusy(true);
    const res = await saveMasterModelVariant({
      id: editing?.id,
      category,
      make: make.trim(),
      model: model.trim(),
      variant: variant.trim(),
      cubic_capacity: cc.trim() !== "" ? Number(cc) : null,
      fuel_type: fuelType.trim() || null,
      seating_capacity: seating.trim() !== "" ? Number(seating) : null,
      body_type: bodyType.trim() || null,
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
    const res = await deleteMasterModelVariant(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "Deleted.");
  }

  const sel = useMasterSelection(filtered, paged);

  async function handleBulkDelete() {
    setBulkDeleting(true);
    const res = await bulkDeleteMasterModels(Array.from(sel.selectedIds));
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete selected models.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted selected models.");
    router.refresh();
  }

  function handleExport() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(
      source.map((r) => ({
        category: r.category,
        make: r.make,
        model: r.model,
        fuel_type: r.fuel_type ?? "",
        body_type: r.body_type ?? "",
        is_popular: r.is_popular,
        is_active: r.is_active,
      })),
      "master-models",
      "Models",
    );
  }

  async function handleImportRows(json: Record<string, unknown>[]) {
    const res = await importMasterModels(json);
    if (!res.ok) {
      toast(res.error ?? "Import failed.", "error");
      return;
    }
    toast(res.message ?? "Models imported.");
    router.refresh();
    return res;
  }

  const mfgOptions = useMemo(() => {
    const set = new Set(manufacturers);
    if (make && !set.has(make)) set.add(make);
    return Array.from(set).sort().map((m) => ({ value: m, label: m }));
  }, [manufacturers, make]);

  const fuelOptions = useMemo(
    () => [
      { value: "", label: "Unspecified" },
      ...fuelTypes.map((f) => ({ value: f, label: f })),
    ],
    [fuelTypes],
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Models &amp; Manufacturers</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Unified vehicle catalog linking Category, Manufacturer, Model, and Fuel Type.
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
                sampleFilename="models-sample"
                sampleRows={[
                  { Category: "4W", Manufacturer: "MARUTI", Model: "SWIFT", "Fuel Type": "PETROL", "Body Type": "Hatchback", Active: "Yes" },
                  { Category: "2W", Manufacturer: "HONDA", Model: "ACTIVA 6G", "Fuel Type": "PETROL", "Body Type": "Scooter", Active: "Yes" },
                ]}
                deleting={bulkDeleting}
              />
              {canManage && (
                <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                  <Plus size={14} />
                  Add model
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
              placeholder="Search make or model…"
              className={cn(CONTROL, "h-9 pl-8 text-xs")}
            />
          </div>
          <span className="text-xs text-ink-muted tabular-nums">
            Showing {filtered.length} of {rows.length} entries
          </span>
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
                      aria-label="Select all visible models"
                    />
                  </th>
                )}
                <th className="py-2.5 pr-4 font-medium w-10">#</th>
                <th className="py-2.5 pr-4 font-medium">Category</th>
                <th className="py-2.5 pr-4 font-medium">Manufacturer</th>
                <th className="py-2.5 pr-4 font-medium">Model</th>
                <th className="py-2.5 pr-4 font-medium">Fuel</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paged.map((row, idx) => (
                <tr key={row.id} className="hover:bg-surface-muted/40 transition-colors">
                  {canManage && (
                    <td className="py-2.5 pr-3">
                      <input
                        type="checkbox"
                        checked={sel.selectedIds.has(row.id)}
                        onChange={() => sel.toggleOne(row.id)}
                        aria-label={`Select ${row.make} ${row.model}`}
                      />
                    </td>
                  )}
                  <td className="py-2.5 pr-4 tabular-nums text-ink-faint">{(page - 1) * pageSize + idx + 1}</td>
                  <td className="py-2.5 pr-4">
                    <Chip tone="neutral">{row.category}</Chip>
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-ink">{row.make}</td>
                  <td className="py-2.5 pr-4 font-semibold text-ink">{row.model}</td>
                  <td className="py-2.5 pr-4 text-ink-muted">{row.fuel_type || "—"}</td>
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
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          total={filtered.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                {editing ? "Edit model / variant" : "Add model / variant"}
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
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Category *</span>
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

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Manufacturer *</span>
                  <CustomSelect
                    value={make}
                    onChange={setMake}
                    options={mfgOptions}
                    searchable
                    placeholder="Select manufacturer"
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Model *</span>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="e.g. SWIFT"
                    className={cn(CONTROL, "h-9")}
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Fuel type</span>
                  <CustomSelect value={fuelType} onChange={setFuelType} options={fuelOptions} />
                </div>

                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Body type</span>
                  <input
                    type="text"
                    value={bodyType}
                    onChange={(e) => setBodyType(e.target.value)}
                    placeholder="e.g. Hatchback"
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 pt-1">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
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
