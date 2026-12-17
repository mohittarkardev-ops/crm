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
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import {
  exportMasterSheet,
  MasterBulkActions,
  useMasterSelection,
} from "@/components/masters/master-bulk-tools";
import {
  bulkDeleteMasterIdvs,
  deleteMasterIdv,
  importMasterIdvs,
  saveMasterIdv,
} from "@/lib/actions/masters";
import { cn } from "@/lib/cn";
import type { MasterDropdownBundle, MasterIdvRow } from "@/lib/data/masters";
import { formatINR } from "@/lib/format";

export function IdvMasterClient({
  initialRows,
  dropdowns,
  canManage,
}: {
  initialRows: MasterIdvRow[];
  dropdowns: MasterDropdownBundle;
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterIdvRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const [query, setQuery] = useState("");
  const [makeFilter, setMakeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => {
    setPage(1);
  }, [query, makeFilter]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterIdvRow | null>(null);
  const [make, setMake] = useState("");
  const [modelVariant, setModelVariant] = useState("");
  const [firstYearIdv, setFirstYearIdv] = useState("");
  const [cc, setCc] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (makeFilter && r.make.toUpperCase() !== makeFilter.toUpperCase()) return false;
      if (!q) return true;
      return r.make.toLowerCase().includes(q) || r.model_variant.toLowerCase().includes(q);
    });
  }, [rows, query, makeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const sel = useMasterSelection(filtered, paginated);

  const makeOptions = useMemo(
    () => dropdowns.manufacturers.map((m) => ({ value: m, label: m })),
    [dropdowns.manufacturers],
  );

  const modelVariantOptions = useMemo(() => {
    const mk = make.trim().toLowerCase();
    const list = dropdowns.models.filter((m) => !mk || m.make.toLowerCase() === mk);
    const labels = Array.from(
      new Set(
        list.map((m) => [m.model, m.variant].filter(Boolean).join(" ").trim()).filter(Boolean),
      ),
    ).sort();
    const opts = labels.map((l) => ({ value: l, label: l }));
    if (modelVariant && !opts.some((o) => o.value.toLowerCase() === modelVariant.toLowerCase())) {
      opts.unshift({ value: modelVariant, label: modelVariant });
    }
    return opts;
  }, [dropdowns.models, make, modelVariant]);

  function openNew() {
    setEditing(null);
    setMake(dropdowns.manufacturers[0] ?? "");
    setModelVariant("");
    setFirstYearIdv("");
    setCc("");
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(r: MasterIdvRow) {
    setEditing(r);
    setMake(r.make);
    setModelVariant(r.model_variant);
    setFirstYearIdv(String(r.first_year_idv));
    setCc(r.cubic_capacity !== null ? String(r.cubic_capacity) : "");
    setIsActive(r.is_active);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await saveMasterIdv({
      id: editing?.id,
      make,
      model_variant: modelVariant,
      first_year_idv: Number(firstYearIdv),
      cubic_capacity: cc.trim() !== "" ? Number(cc) : null,
      is_active: isActive,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to save IDV entry.", "error");
      return;
    }
    toast(res.message ?? "Saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteMasterIdv(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "Deleted.");
  }

  async function handleBulkDelete() {
    setBulkDeleting(true);
    const res = await bulkDeleteMasterIdvs(Array.from(sel.selectedIds));
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete selected entries.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted.");
    router.refresh();
  }

  function handleExport() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(
      source.map((r) => ({
        Make: r.make,
        "Model & Variant": r.model_variant,
        "Vehicle IDV for 1st Year Only": r.first_year_idv,
        CC: r.cubic_capacity ?? "",
        Active: r.is_active ? "Yes" : "No",
      })),
      "idv-master",
      "IDVMaster",
    );
    toast(`Exported ${source.length} IDV record(s).`);
  }

  async function handleImportRows(json: Record<string, unknown>[]) {
    const res = await importMasterIdvs(json);
    if (!res.ok) {
      toast(res.error ?? "Import failed.", "error");
      return;
    }
    toast(res.message ?? "IDV Master imported.");
    router.refresh();
    return res;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>IDV Master (1st Year Reference IDV)</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Standardized 1st-year vehicle IDV by Make and Model &amp; Variant for automatic quote pre-fill.
              </p>
            </div>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <MasterBulkActions
                canManage={canManage}
                selectedCount={sel.selectedIds.size}
                filteredCount={filtered.length}
                onSelectAllFiltered={sel.selectAllFiltered}
                onClearSelection={sel.clearSelection}
                onBulkDelete={handleBulkDelete}
                onExport={handleExport}
                onImportRows={handleImportRows}
                sampleFilename="idv-master-sample"
                sampleRows={[
                  {
                    Make: "MARUTI",
                    "Model & Variant": "SWIFT VXI",
                    "Vehicle IDV for 1st Year Only": 650000,
                    CC: 1197,
                    Active: "Yes",
                  },
                  {
                    Make: "HYUNDAI",
                    "Model & Variant": "CRETA SX PETROL",
                    "Vehicle IDV for 1st Year Only": 1350000,
                    CC: 1497,
                    Active: "Yes",
                  },
                ]}
                deleting={bulkDeleting}
              />
              {canManage && (
                <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                  <Plus size={14} />
                  Add IDV
                </Button>
              )}
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search make or model & variant…"
                className={cn(CONTROL, "h-9 pl-8 text-xs")}
              />
            </div>

            <div className="w-48">
              <CustomSelect
                value={makeFilter}
                onChange={setMakeFilter}
                searchable
                options={[
                  { value: "", label: "All makes" },
                  ...makeOptions,
                ]}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <span className="text-xs text-ink-muted tabular-nums">{filtered.length} entries</span>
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
                <th className="py-2.5 pr-4 font-medium w-10">#</th>
                <th className="py-2.5 pr-4 font-medium">Make</th>
                <th className="py-2.5 pr-4 font-medium">Model &amp; Variant</th>
                <th className="py-2.5 pr-4 font-medium text-right">Vehicle IDV for 1st Year Only</th>
                <th className="py-2.5 pr-4 font-medium text-right">CC</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 6} className="py-10 text-center text-ink-muted">
                    No IDV entries yet. Add or import Make, Model &amp; Variant, and 1st Year IDV.
                  </td>
                </tr>
              ) : (
                paginated.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-surface-muted/40 transition-colors">
                    {canManage && (
                      <td className="py-2.5 pr-3">
                        <input
                          type="checkbox"
                          checked={sel.selectedIds.has(row.id)}
                          onChange={() => sel.toggleOne(row.id)}
                          aria-label={`Select ${row.make} ${row.model_variant}`}
                        />
                      </td>
                    )}
                    <td className="py-2.5 pr-4 tabular-nums text-ink-faint">{(safePage - 1) * pageSize + idx + 1}</td>
                    <td className="py-2.5 pr-4 font-semibold text-ink">{row.make}</td>
                    <td className="py-2.5 pr-4 font-medium text-ink">{row.model_variant}</td>
                    <td className="py-2.5 pr-4 text-right font-mono font-bold text-ink tabular-nums">
                      {formatINR(row.first_year_idv)}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-ink-muted">
                      {row.cubic_capacity ?? "—"}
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
                            title="Delete IDV entry?"
                            ariaLabel="Delete IDV entry"
                            className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-negative"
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

        <TablePagination
          total={filtered.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                {editing ? "Edit IDV Entry" : "Add IDV Entry"}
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
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Make *</span>
                <CustomSelect
                  value={make}
                  onChange={(v) => {
                    setMake(v);
                    setModelVariant("");
                  }}
                  searchable
                  options={makeOptions}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Model &amp; Variant *</span>
                <CustomSelect
                  value={modelVariant}
                  onChange={(v) => {
                    setModelVariant(v);
                    const matched = dropdowns.models.find(
                      (m) =>
                        m.make.toLowerCase() === make.toLowerCase() &&
                        [m.model, m.variant].filter(Boolean).join(" ").trim().toLowerCase() === v.toLowerCase(),
                    );
                    if (matched?.cubic_capacity && !cc) {
                      setCc(String(matched.cubic_capacity));
                    }
                  }}
                  searchable
                  placeholder="Select model & variant…"
                  options={modelVariantOptions}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Vehicle IDV for 1st Year Only (₹) *</span>
                  <input
                    type="number"
                    required
                    min={1}
                    value={firstYearIdv}
                    onChange={(e) => setFirstYearIdv(e.target.value)}
                    placeholder="e.g. 650000"
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Cubic Capacity (CC)</span>
                  <input
                    type="number"
                    min={50}
                    value={cc}
                    onChange={(e) => setCc(e.target.value)}
                    placeholder="e.g. 1197"
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 pt-1">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                <span className="font-medium text-ink">Active in IDV lookups</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  {editing ? "Save changes" : "Add IDV"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
