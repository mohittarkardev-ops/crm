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
import { toast } from "@/components/ui/toaster";
import {
  exportMasterSheet,
  MasterBulkActions,
  useMasterSelection,
} from "@/components/masters/master-bulk-tools";
import {
  bulkDeleteMasterCities,
  deleteMasterCity,
  importMasterCities,
  saveMasterCity,
} from "@/lib/actions/masters";
import { cn } from "@/lib/cn";
import type { MasterCityRow } from "@/lib/data/masters";

export function CityMasterClient({
  initialRows,
  canManage,
}: {
  initialRows: MasterCityRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterCityRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [cityFilter, setCityFilter] = useState("");
  const [codeFilter, setCodeFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterCityRow | null>(null);

  const [name, setName] = useState("");
  const [rtoCode, setRtoCode] = useState("");
  const [stateName, setStateName] = useState("Gujarat");
  const [zone, setZone] = useState<"A" | "B">("B");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const states = useMemo(
    () => Array.from(new Set(rows.map((r) => r.state))).sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const cf = cityFilter.trim().toLowerCase();
    const kf = codeFilter.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!stateFilter || r.state === stateFilter) &&
        (!cf || r.name.toLowerCase().includes(cf) || r.state.toLowerCase().includes(cf)) &&
        (!kf || r.rto_code.toLowerCase().includes(kf)),
    );
  }, [rows, cityFilter, codeFilter, stateFilter]);

  const sel = useMasterSelection(filtered, filtered);

  function handleExport() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(
      source.map((r) => ({
        name: r.name,
        rto_code: r.rto_code,
        state: r.state,
        zone: r.zone,
        is_active: r.is_active,
      })),
      "all-india-rto-cities",
      "CitiesRTO",
    );
  }

  async function handleBulkDelete() {
    setBulkDeleting(true);
    const res = await bulkDeleteMasterCities(Array.from(sel.selectedIds));
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete selected cities.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted selected cities.");
    router.refresh();
  }

  async function handleImportRows(json: Record<string, unknown>[]) {
    const res = await importMasterCities(json);
    if (!res.ok) {
      toast(res.error ?? "Import failed.", "error");
      return;
    }
    toast(res.message ?? "Cities imported.");
    router.refresh();
    return res;
  }

  function openNew() {
    setEditing(null);
    setName("");
    setRtoCode("");
    setStateName("Gujarat");
    setZone("B");
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(row: MasterCityRow) {
    setEditing(row);
    setName(row.name);
    setRtoCode(row.rto_code);
    setStateName(row.state);
    setZone(row.zone === "A" ? "A" : "B");
    setIsActive(row.is_active);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !rtoCode.trim()) {
      toast("City name and RTO code are required.", "error");
      return;
    }
    setBusy(true);
    const res = await saveMasterCity({
      id: editing?.id,
      name: name.trim(),
      rto_code: rtoCode.trim(),
      state: stateName.trim() || "Gujarat",
      zone,
      is_active: isActive,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to save city.", "error");
      return;
    }
    toast(res.message ?? "City saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteMasterCity(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete city.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "City deleted.");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Cities &amp; RTO Codes</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Standardized city and RTO prefix directory used across policies, claims, and master data.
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
                sampleFilename="cities-rto-sample"
                sampleRows={[
                  { City: "RAJKOT", "RTO Code": "GJ03", State: "Gujarat", Zone: "B", Active: "Yes" },
                  { City: "AHMEDABAD", "RTO Code": "GJ01", State: "Gujarat", Zone: "A", Active: "Yes" },
                ]}
                deleting={bulkDeleting}
              />
              {canManage && (
                <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                  <Plus size={14} />
                  Add city
                </Button>
              )}
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                placeholder="Search city or state…"
                className={cn(CONTROL, "h-9 pl-8 text-xs")}
              />
            </div>
            <div className="relative w-36">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={codeFilter}
                onChange={(e) => setCodeFilter(e.target.value)}
                placeholder="RTO code…"
                className={cn(CONTROL, "h-9 pl-8 text-xs font-mono uppercase")}
              />
            </div>
            <div className="w-48">
              <CustomSelect
                value={stateFilter}
                onChange={setStateFilter}
                searchable
                options={[
                  { value: "", label: "All states (36)" },
                  ...states.map((s) => ({ value: s, label: s })),
                ]}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <span className="text-xs text-ink-muted tabular-nums">
            {filtered.length} {filtered.length === 1 ? "city" : "cities"}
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
                      aria-label="Select all visible cities"
                    />
                  </th>
                )}
                <th className="py-2.5 pr-4 font-medium w-12">#</th>
                <th className="py-2.5 pr-4 font-medium">City</th>
                <th className="py-2.5 pr-4 font-medium">Code</th>
                <th className="py-2.5 pr-4 font-medium">State</th>
                <th className="py-2.5 pr-4 font-medium">Zone</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 6} className="py-8 text-center text-ink-muted">
                    No cities match your filter.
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
                    <td className="py-2.5 pr-4 font-mono font-semibold text-ink">{row.rto_code}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">{row.state}</td>
                    <td className="py-2.5 pr-4">
                      <Chip tone={row.zone === "A" ? "accent" : "neutral"}>Zone {row.zone}</Chip>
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
                            title="Delete city?"
                            ariaLabel="Delete city"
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
              <h3 className="text-sm font-semibold text-ink">{editing ? "Edit city" : "Add city"}</h3>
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
                <span className="font-medium text-ink-muted">City name *</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  placeholder="e.g. AHMEDABAD"
                  className={cn(CONTROL, "h-9 uppercase")}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">RTO code *</span>
                  <input
                    type="text"
                    required
                    value={rtoCode}
                    onChange={(e) => setRtoCode(e.target.value.toUpperCase())}
                    placeholder="e.g. GJ01"
                    className={cn(CONTROL, "h-9 font-mono uppercase")}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">State</span>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Gujarat"
                    className={cn(CONTROL, "h-9")}
                  />
                </label>

                <div className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">IRDA Tariff Zone *</span>
                  <CustomSelect
                    value={zone}
                    onChange={(v) => setZone(v === "A" ? "A" : "B")}
                    options={[
                      { value: "A", label: "Zone A (Metro Cities: Ahmedabad, Mumbai, Delhi, etc.)" },
                      { value: "B", label: "Zone B (Rest of India)" },
                    ]}
                  />
                </div>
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
                  {editing ? "Save changes" : "Add city"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
