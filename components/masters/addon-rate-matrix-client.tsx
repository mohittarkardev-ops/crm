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
  bulkDeleteAddonRateRules,
  deleteAddonRateRule,
  importAddonRateRules,
  saveAddonRateRule,
} from "@/lib/actions/rate-matrices";
import { cn } from "@/lib/cn";
import type { MasterDropdownBundle } from "@/lib/data/masters";
import type { AddonRateRule } from "@/lib/quote-calculator";
import { resolveModelDefaults } from "@/lib/vehicle-catalog";

export function AddonRateMatrixClient({
  initialRows,
  dropdowns,
  canManage,
}: {
  initialRows: AddonRateRule[];
  dropdowns: MasterDropdownBundle;
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<AddonRateRule[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [query, setQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AddonRateRule | null>(null);
  const [company, setCompany] = useState("");
  const [mfg, setMfg] = useState("");
  const [model, setModel] = useState("");
  const [fuel, setFuel] = useState("");
  const [age, setAge] = useState("0");
  const [plan, setPlan] = useState("");
  const [rate, setRate] = useState("0");
  const [ncb, setNcb] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  useEffect(() => {
    setPage(1);
  }, [query, companyFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (companyFilter && r.company_name !== companyFilter) return false;
      if (!q) return true;
      return (
        r.company_name.toLowerCase().includes(q) ||
        r.addon_plan.toLowerCase().includes(q) ||
        (r.manufacturer_name ?? "").toLowerCase().includes(q) ||
        (r.model ?? "").toLowerCase().includes(q) ||
        (r.city ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, query, companyFilter]);

  function openNew() {
    setEditing(null);
    setCompany(dropdowns.companies[0] ?? "");
    setMfg("");
    setModel("");
    setFuel("");
    setAge("0");
    setPlan(dropdowns.addonPlans[0] ?? "ZCE");
    setRate("0.50");
    setNcb("");
    setCity("");
    setModalOpen(true);
  }

  function openEdit(r: AddonRateRule) {
    setEditing(r);
    setCompany(r.company_name);
    setMfg(r.manufacturer_name ?? "");
    setModel(r.model ?? "");
    setFuel(r.fuel_type ?? "");
    setAge(String(r.vehicle_age));
    setPlan(r.addon_plan);
    setRate(String(r.rate));
    setNcb(r.ncb !== null ? String(r.ncb) : "");
    setCity(r.city ?? "");
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await saveAddonRateRule({
      id: editing?.id,
      company_name: company,
      manufacturer_name: mfg || null,
      model: model || null,
      fuel_type: fuel || null,
      vehicle_age: Number(age) || 0,
      addon_plan: plan,
      rate: Number(rate) || 0,
      ncb: ncb !== "" ? Number(ncb) : null,
      city: city || null,
      is_active: true,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to save AddOn rate.", "error");
      return;
    }
    toast(res.message ?? "Saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteAddonRateRule(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "Deleted.");
  }

  const paged = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  );
  const sel = useMasterSelection(filtered, paged);

  async function handleBulkDelete() {
    setBulkDeleting(true);
    const res = await bulkDeleteAddonRateRules(Array.from(sel.selectedIds));
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete selected rules.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted selected rules.");
    router.refresh();
  }

  async function handleImportRows(json: Record<string, unknown>[]) {
    const res = await importAddonRateRules(json);
    if (!res.ok) toast(res.error ?? "Import failed.", "error");
    else {
      toast(res.message ?? "Imported.");
      router.refresh();
    }
  }

  function handleExport() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(source as unknown as Record<string, unknown>[], "addon-rates", "AddOnRates");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>AddOn Rate Matrix</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Tariff rate percentages by Company, Manufacturer, Model, Fuel, Vehicle Age, AddOn Plan, NCB, and City.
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
                sampleFilename="addon-rates-sample"
                sampleRows={[
                  {
                    Company: "TATA AIG GENERAL INSURANCE CO LTD",
                    "AddOn Plan": "ZCE",
                    "Vehicle Age": 1,
                    "Min IDV": 0,
                    "Max IDV": 500000,
                    "Rate (%)": 0.52,
                    Active: "Yes",
                  },
                  {
                    Company: "ICICI LOMBARD GENERAL INSURANCE CO LTD",
                    "AddOn Plan": "ZERO DEP",
                    "Vehicle Age": 2,
                    "Min IDV": 500001,
                    "Max IDV": 1500000,
                    "Rate (%)": 0.65,
                    Active: "Yes",
                  },
                ]}
                deleting={bulkDeleting}
              />
              {canManage && (
                <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                  <Plus size={14} />
                  Add AddOn rate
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
                placeholder="Search plan, make, model, city…"
                className={cn(CONTROL, "h-9 pl-8 text-xs")}
              />
            </div>
            <div className="w-56">
              <CustomSelect
                value={companyFilter}
                onChange={setCompanyFilter}
                searchable
                options={[
                  { value: "", label: "All companies" },
                  ...dropdowns.companies.map((c) => ({ value: c, label: c })),
                ]}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <span className="text-xs text-ink-muted tabular-nums">{filtered.length} rules</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
                {canManage && (
                  <th className="py-2.5 pr-3 w-8">
                    <input
                      type="checkbox"
                      checked={sel.allVisibleSelected}
                      onChange={sel.toggleVisible}
                      aria-label="Select all visible rules"
                    />
                  </th>
                )}
                <th className="py-2.5 pr-4 font-medium w-10">#</th>
                <th className="py-2.5 pr-4 font-medium">Company</th>
                <th className="py-2.5 pr-4 font-medium">AddOn Plan</th>
                <th className="py-2.5 pr-4 font-medium text-right">Rate (%)</th>
                <th className="py-2.5 pr-4 font-medium">Manufacturer</th>
                <th className="py-2.5 pr-4 font-medium">Model</th>
                <th className="py-2.5 pr-4 font-medium">Fuel</th>
                <th className="py-2.5 pr-4 font-medium text-right">Age (yrs)</th>
                <th className="py-2.5 pr-4 font-medium text-right">NCB</th>
                <th className="py-2.5 pr-4 font-medium">City</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-ink-muted">
                    No AddOn rate rules yet. Add a rule or import your tariff sheet.
                  </td>
                </tr>
              ) : (
                paged.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                    {canManage && (
                      <td className="py-2.5 pr-3">
                        <input
                          type="checkbox"
                          checked={sel.selectedIds.has(r.id)}
                          onChange={() => sel.toggleOne(r.id)}
                          aria-label={`Select ${r.company_name} ${r.addon_plan}`}
                        />
                      </td>
                    )}
                    <td className="py-2.5 pr-4 tabular-nums text-ink-faint">{(page - 1) * pageSize + idx + 1}</td>
                    <td className="py-2.5 pr-4 font-semibold text-ink">{r.company_name}</td>
                    <td className="py-2.5 pr-4">
                      <Chip tone="accent">{r.addon_plan}</Chip>
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-bold text-ink tabular-nums">
                      {r.rate}%
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted">{r.manufacturer_name || "All"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">{r.model || "All"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">{r.fuel_type || "All"}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-ink-muted">{r.vehicle_age}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-ink-muted">
                      {r.ncb !== null ? `${r.ncb}%` : "Any"}
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted">{r.city || "All"}</td>
                    {canManage && (
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                            title="Edit"
                          >
                            <Pencil size={14} />
                          </button>
                          <ConfirmButton
                            title="Delete rate rule?"
                            ariaLabel="Delete rate rule"
                            className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-negative"
                            onConfirm={() => void handleDelete(r.id)}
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
                {editing ? "Edit AddOn rate rule" : "Add AddOn rate rule"}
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
                <div className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Company *</span>
                  <CustomSelect
                    value={company}
                    onChange={setCompany}
                    searchable
                    options={dropdowns.companies.map((c) => ({ value: c, label: c }))}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">AddOn Plan *</span>
                  <CustomSelect
                    value={plan}
                    onChange={setPlan}
                    searchable
                    options={(dropdowns.addonPlans.length > 0 ? dropdowns.addonPlans : ["ZCE"]).map((p) => ({
                      value: p,
                      label: p,
                    }))}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">AddOn Rate (%) *</span>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Manufacturer (optional)</span>
                  <CustomSelect
                    value={mfg}
                    onChange={(v) => {
                      setMfg(v);
                      setModel("");
                    }}
                    searchable
                    options={[
                      { value: "", label: "All manufacturers" },
                      ...dropdowns.manufacturers.map((m) => ({ value: m, label: m })),
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Model (optional)</span>
                  <CustomSelect
                    value={model}
                    onChange={(v) => {
                      setModel(v);
                      if (!v) return;
                      const resolved = resolveModelDefaults(dropdowns.models, {
                        model: v,
                        make: mfg,
                        availableMakes: dropdowns.manufacturers,
                        availableFuels: dropdowns.fuelTypes,
                      });
                      if (!mfg && resolved.make) setMfg(resolved.make);
                      if (resolved.fuel) setFuel(resolved.fuel);
                    }}
                    searchable
                    options={(() => {
                      const mk = mfg.trim().toLowerCase();
                      const names = Array.from(
                        new Set(
                          dropdowns.models
                            .filter((m) => !mk || m.make.toLowerCase() === mk)
                            .map((m) => m.model)
                            .filter(Boolean),
                        ),
                      ).sort();
                      const opts = [{ value: "", label: "All models" }, ...names.map((n) => ({ value: n, label: n }))];
                      if (model && !opts.some((o) => o.value.toLowerCase() === model.toLowerCase())) {
                        opts.push({ value: model, label: model });
                      }
                      return opts;
                    })()}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Fuel Type (optional)</span>
                  <CustomSelect
                    value={fuel}
                    onChange={setFuel}
                    options={[
                      { value: "", label: "All fuels" },
                      ...dropdowns.fuelTypes.map((f) => ({ value: f, label: f })),
                    ]}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Vehicle Age (years)</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">City (optional)</span>
                  <CustomSelect
                    value={city}
                    onChange={setCity}
                    searchable
                    options={[
                      { value: "", label: "All cities" },
                      ...dropdowns.cities.map((c) => ({ value: c.name, label: `${c.name} (${c.rtoCode})` })),
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">NCB % (optional)</span>
                  <CustomSelect
                    value={ncb}
                    onChange={setNcb}
                    options={[
                      { value: "", label: "Any" },
                      ...dropdowns.ncbs.map((n) => {
                        const clean = n.replace(/%/g, "").trim();
                        return { value: clean, label: n.includes("%") ? n : `${clean}%` };
                      }),
                    ]}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  {editing ? "Save changes" : "Add rule"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
