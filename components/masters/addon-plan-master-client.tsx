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
import { bulkDeleteMasterAddonPlans, deleteMasterAddonPlan, saveMasterAddonPlan } from "@/lib/actions/masters";
import { exportMasterSheet, MasterBulkActions, useMasterSelection } from "@/components/masters/master-bulk-tools";
import { cn } from "@/lib/cn";
import type { MasterAddonPlanRow } from "@/lib/data/masters";

export function AddonPlanMasterClient({
  initialRows,
  companies,
  availableCoverages,
  canManage,
}: {
  initialRows: MasterAddonPlanRow[];
  companies: { id: string; name: string }[];
  availableCoverages: string[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterAddonPlanRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterAddonPlanRow | null>(null);

  const [name, setName] = useState("");
  const [insurerId, setInsurerId] = useState("");
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [rate, setRate] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [addonFilter, setAddonFilter] = useState("");

  const allOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: { label: string; group: "Policy Coverage" }[] = [];
    for (const c of availableCoverages) {
      if (!seen.has(c)) {
        seen.add(c);
        out.push({ label: c, group: "Policy Coverage" });
      }
    }
    for (const s of selectedAddons) {
      if (!seen.has(s)) {
        seen.add(s);
        out.push({ label: s, group: "Policy Coverage" });
      }
    }
    return out;
  }, [availableCoverages, selectedAddons]);

  const filteredOptions = useMemo(() => {
    const q = addonFilter.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [allOptions, addonFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.insurer_name ?? "").toLowerCase().includes(q) ||
        r.addons.some((a) => a.toLowerCase().includes(q)),
    );
  }, [rows, query]);

  function openNew() {
    setEditing(null);
    setName("");
    setInsurerId("");
    setSelectedAddons([]);
    setRate("");
    setDescription("");
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(row: MasterAddonPlanRow) {
    setEditing(row);
    setName(row.name);
    setInsurerId(row.insurer_id ?? "");
    setSelectedAddons(row.addons ?? []);
    setRate(row.rate !== null ? String(row.rate) : "");
    setDescription(row.description ?? "");
    setIsActive(row.is_active);
    setModalOpen(true);
  }

  function toggleAddon(addon: string) {
    setSelectedAddons((prev) =>
      prev.includes(addon) ? prev.filter((a) => a !== addon) : [...prev, addon],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast("Plan name is required.", "error");
      return;
    }
    setBusy(true);
    const res = await saveMasterAddonPlan({
      id: editing?.id,
      name: name.trim(),
      insurer_id: insurerId || null,
      addons: selectedAddons,
      rate: rate.trim() !== "" ? Number(rate) : null,
      description: description.trim() || null,
      is_active: isActive,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to save AddOn plan.", "error");
      return;
    }
    toast(res.message ?? "Saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteMasterAddonPlan(id);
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
    const res = await bulkDeleteMasterAddonPlans(ids);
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
        Company: r.insurer_name || "All companies",
        "Included Coverages": r.addons.join(", "),
        Rate: r.rate ?? "",
        Description: r.description ?? "",
        Active: r.is_active ? "Yes" : "No",
      })),
      "addon-plans-master",
      "AddOn Plans",
    );
    toast(`Exported ${source.length} AddOn plan(s).`);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>AddOn Plans</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Pre-bundled add-on packages with standard rates for motor quoting and master data.
              </p>
            </div>
          }
          action={
            canManage && (
              <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                <Plus size={14} />
                Add AddOn plan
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
              placeholder="Search plans…"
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
            <span className="text-xs text-ink-muted tabular-nums">{filtered.length} plans</span>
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
                <th className="py-2.5 pr-4 font-medium w-10">#</th>
                <th className="py-2.5 pr-4 font-medium">Plan name</th>
                <th className="py-2.5 pr-4 font-medium">Company</th>
                <th className="py-2.5 pr-4 font-medium">Included Coverages</th>
                <th className="py-2.5 pr-4 font-medium text-right">Rate</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 6} className="py-8 text-center text-ink-muted">
                    No AddOn plans created yet.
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
                    <td className="py-2.5 pr-4 text-ink-muted">{row.insurer_name || "All companies"}</td>
                    <td className="py-2.5 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {row.addons.length === 0 ? (
                          <span className="text-ink-faint">—</span>
                        ) : (
                          row.addons.map((a) => (
                            <Chip key={a} tone="neutral">
                              {a}
                            </Chip>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-ink">
                      {row.rate !== null ? row.rate : "—"}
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
                            title="Delete plan?"
                            ariaLabel="Delete plan"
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
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                {editing ? "Edit AddOn plan" : "Add AddOn plan"}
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
                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Plan name *</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Gold Zero-Dep Bundle"
                    className={cn(CONTROL, "h-9")}
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Insurance company (optional)</span>
                  <CustomSelect
                    value={insurerId}
                    onChange={setInsurerId}
                    searchable
                    options={[
                      { value: "", label: "All companies" },
                      ...companies.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">AddOn rate</span>
                  <input
                    type="number"
                    step="any"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    placeholder="e.g. 0.45"
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink-muted">
                    Included Policy Coverages ({selectedAddons.length} selected)
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedAddons(allOptions.map((o) => o.label))}
                      className="font-medium text-ink underline hover:text-accent-strong"
                    >
                      Select all
                    </button>
                    {selectedAddons.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedAddons([])}
                        className="text-ink-muted hover:text-ink"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="search"
                  value={addonFilter}
                  onChange={(e) => setAddonFilter(e.target.value)}
                  placeholder="Filter policy coverages…"
                  className={cn(CONTROL, "h-8 text-[11px]")}
                />
                <div className="max-h-44 overflow-y-auto rounded-tile border border-divider bg-surface-muted/30 p-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {filteredOptions.length === 0 ? (
                      <span className="text-[11px] text-ink-muted">
                        No matching coverages or addons found in Masters.
                      </span>
                    ) : (
                      filteredOptions.map((item) => {
                        const active = selectedAddons.includes(item.label);
                        return (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => toggleAddon(item.label)}
                            title={item.group}
                            className={cn(
                              "rounded-control px-2.5 py-1 text-left text-[11px] font-medium transition-colors border",
                              active
                                ? "border-accent-strong bg-accent text-ink"
                                : "border-divider bg-surface-strong text-ink-muted hover:text-ink",
                            )}
                          >
                            {item.label}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Description</span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional note"
                  className={cn(CONTROL, "h-9")}
                />
              </label>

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
