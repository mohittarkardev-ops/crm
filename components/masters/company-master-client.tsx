"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, MapPin, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CONTROL } from "@/components/ui/field";
import { InsurerLogo } from "@/components/ui/insurer-logo";
import { Segmented } from "@/components/ui/segmented";
import { toast } from "@/components/ui/toaster";
import {
  exportMasterSheet,
  MasterBulkActions,
  useMasterSelection,
} from "@/components/masters/master-bulk-tools";
import {
  bulkDeleteMasterCompanies,
  deleteMasterCompany,
  importMasterCompanies,
  saveMasterCompany,
} from "@/lib/actions/masters";
import { cn } from "@/lib/cn";
import type { CompanyAddress, MasterCompanyRow } from "@/lib/data/masters";

export function CompanyMasterClient({
  initialRows,
  canManage,
}: {
  initialRows: MasterCompanyRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterCompanyRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [view, setView] = useState<"companies" | "branches">("companies");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterCompanyRow | null>(null);

  const [name, setName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [bgColor, setBgColor] = useState("#404040");
  const [textColor, setTextColor] = useState("#FFFFFF");
  const [saodBenefits, setSaodBenefits] = useState("");
  const [packageBenefits, setPackageBenefits] = useState("");
  const [paToOwner, setPaToOwner] = useState("");
  const [brochureUrl, setBrochureUrl] = useState("");
  const [addresses, setAddresses] = useState<CompanyAddress[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.addresses.some((a) => a.city.toLowerCase().includes(q) || a.address.toLowerCase().includes(q)),
    );
  }, [rows, query]);

  function openNew() {
    setEditing(null);
    setName("");
    setLogoUrl("");
    setBgColor("#404040");
    setTextColor("#FFFFFF");
    setSaodBenefits("");
    setPackageBenefits("");
    setPaToOwner("");
    setBrochureUrl("");
    setAddresses([]);
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(row: MasterCompanyRow) {
    setEditing(row);
    setName(row.name);
    setLogoUrl(row.logo_url ?? "");
    setBgColor(row.bg_color ?? "#404040");
    setTextColor(row.text_color ?? "#FFFFFF");
    setSaodBenefits(row.saod_benefits !== null ? String(row.saod_benefits) : "");
    setPackageBenefits(row.package_benefits !== null ? String(row.package_benefits) : "");
    setPaToOwner(row.pa_to_owner !== null && row.pa_to_owner !== undefined ? String(row.pa_to_owner) : "");
    setBrochureUrl(row.brochure_url ?? "");
    setAddresses(row.addresses ?? []);
    setIsActive(row.is_active);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast("Company name is required.", "error");
      return;
    }
    setBusy(true);
    const res = await saveMasterCompany({
      id: editing?.id,
      name: name.trim(),
      logo_url: logoUrl.trim() || null,
      bg_color: bgColor.trim() || null,
      text_color: textColor.trim() || null,
      saod_benefits: saodBenefits.trim() !== "" ? Number(saodBenefits) : null,
      package_benefits: packageBenefits.trim() !== "" ? Number(packageBenefits) : null,
      pa_to_owner: paToOwner.trim() !== "" ? Number(paToOwner) : null,
      brochure_url: brochureUrl.trim() || null,
      addresses: addresses.filter((a) => a.city.trim() || a.address.trim()),
      is_active: isActive,
    });
    setBusy(false);

    if (!res.ok) {
      toast(res.error ?? "Failed to save company.", "error");
      return;
    }
    toast(res.message ?? "Company saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteMasterCompany(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete company.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "Company deleted.");
  }

  const sel = useMasterSelection(filtered, filtered);

  async function handleBulkDelete() {
    setBulkDeleting(true);
    const ids = Array.from(sel.selectedIds);
    const res = await bulkDeleteMasterCompanies(ids);
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete selected companies.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted selected companies.");
    router.refresh();
  }

  function handleExport() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(
      source.map((r) => ({
        name: r.name,
        logo_url: r.logo_url ?? "",
        bg_color: r.bg_color ?? "",
        text_color: r.text_color ?? "",
        saod_benefits: r.saod_benefits ?? "",
        package_benefits: r.package_benefits ?? "",
        pa_to_owner: r.pa_to_owner ?? "",
        brochure_url: r.brochure_url ?? "",
        is_active: r.is_active,
      })),
      "master-companies",
      "Companies",
    );
  }

  async function handleImportRows(json: Record<string, unknown>[]) {
    const res = await importMasterCompanies(json);
    if (!res.ok) {
      toast(res.error ?? "Import failed.", "error");
      return;
    }
    toast(res.message ?? "Companies imported.");
    router.refresh();
    return res;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Insurance Companies</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Central insurer directory with brand colors, SAOD/Package benefit limits, and branch addresses.
              </p>
            </div>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label="View mode"
                options={[
                  { value: "companies", label: "Company" },
                  { value: "branches", label: "Branch Directory" },
                ]}
                value={view}
                onChange={setView}
              />
              {view === "companies" && (
                <MasterBulkActions
                  canManage={canManage}
                  selectedCount={sel.selectedIds.size}
                  filteredCount={filtered.length}
                  onSelectAllFiltered={sel.selectAllFiltered}
                  onClearSelection={sel.clearSelection}
                  onBulkDelete={handleBulkDelete}
                  onExport={handleExport}
                  onImportRows={handleImportRows}
                  sampleFilename="companies-sample"
                  sampleRows={[
                    {
                      Company: "TATA AIG GENERAL INSURANCE CO LTD",
                      "BG Color": "#1F497D",
                      "Text Color": "#FFFFFF",
                      "SAOD Benefits": 986,
                      "Package Benefits": 1200,
                      "PA to Owner": 330,
                      "Logo URL": "",
                      Active: "Yes",
                    },
                  ]}
                  deleting={bulkDeleting}
                />
              )}
              {canManage && (
                <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                  <Plus size={14} />
                  Add company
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
              placeholder="Search company or city…"
              className={cn(CONTROL, "h-9 pl-8 text-xs")}
            />
          </div>
          <span className="text-xs text-ink-muted tabular-nums">
            {filtered.length} {filtered.length === 1 ? "company" : "companies"}
          </span>
        </div>

        {view === "companies" ? (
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
                        aria-label="Select all visible companies"
                      />
                    </th>
                  )}
                  <th className="py-2.5 pr-4 font-medium w-10">#</th>
                  <th className="py-2.5 pr-4 font-medium">Company name</th>
                  <th className="py-2.5 pr-4 font-medium">Logo</th>
                  <th className="py-2.5 pr-4 font-medium">Background</th>
                  <th className="py-2.5 pr-4 font-medium">Text color</th>
                  <th className="py-2.5 pr-4 font-medium text-right">SAOD benefits</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Package benefits</th>
                  <th className="py-2.5 pr-4 font-medium text-right">PA to owner</th>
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
                      <InsurerLogo name={row.name} logoUrl={row.logo_url} size="md" />
                    </td>
                    <td className="py-2.5 pr-4">
                      {row.bg_color ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink">
                          <span
                            className="size-3.5 rounded-[3px] border border-divider"
                            style={{ backgroundColor: row.bg_color }}
                          />
                          {row.bg_color}
                        </span>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      {row.text_color ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink">
                          <span
                            className="size-3.5 rounded-[3px] border border-divider"
                            style={{ backgroundColor: row.text_color }}
                          />
                          {row.text_color}
                        </span>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-ink">
                      {row.saod_benefits !== null ? row.saod_benefits : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-ink">
                      {row.package_benefits !== null ? row.package_benefits : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-ink">
                      {row.pa_to_owner !== null && row.pa_to_owner !== undefined ? row.pa_to_owner : "—"}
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
                            title="Edit company"
                          >
                            <Pencil size={14} />
                          </button>
                          <ConfirmButton
                            title="Delete company?"
                            ariaLabel="Delete company"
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
        ) : (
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
                        aria-label="Select all visible companies"
                      />
                    </th>
                  )}
                  <th className="py-2.5 pr-4 font-medium w-10">#</th>
                  <th className="py-2.5 pr-4 font-medium w-64">Company name</th>
                  <th className="py-2.5 pr-4 font-medium">Branch addresses</th>
                  {canManage && <th className="py-2.5 text-right font-medium w-20">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {filtered.map((row, idx) => (
                  <tr key={row.id} className="align-top hover:bg-surface-muted/40 transition-colors">
                    <td className="py-3 pr-4 tabular-nums text-ink-faint">{idx + 1}</td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <InsurerLogo name={row.name} logoUrl={row.logo_url} size="sm" />
                        <span className="font-semibold text-ink">{row.name}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      {row.addresses.length === 0 ? (
                        <span className="text-ink-faint">No branch addresses recorded</span>
                      ) : (
                        <ul className="space-y-1.5">
                          {row.addresses.map((addr, aIdx) => (
                            <li key={aIdx} className="flex items-start gap-2 text-ink-muted">
                              <MapPin size={13} className="mt-0.5 shrink-0 text-ink-faint" />
                              <span>
                                <strong className="font-semibold text-ink">{addr.city}:</strong> {addr.address}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    {canManage && (
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          title="Edit branches"
                        >
                          <Pencil size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <div className="flex items-center gap-2">
                <Building2 size={16} className="text-ink-muted" />
                <h3 className="text-sm font-semibold text-ink">{editing ? "Edit company" : "Add company"}</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-medium text-ink-muted">Company name *</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. HDFC ERGO GIC LTD"
                    className={cn(CONTROL, "h-9")}
                  />
                </label>

                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-medium text-ink-muted">Logo URL</span>
                  <input
                    type="url"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://…"
                    className={cn(CONTROL, "h-9")}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Background color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={bgColor || "#404040"}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="h-9 w-11 cursor-pointer rounded-control border border-divider bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className={cn(CONTROL, "h-9 font-mono")}
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Text color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={textColor || "#FFFFFF"}
                      onChange={(e) => setTextColor(e.target.value)}
                      className="h-9 w-11 cursor-pointer rounded-control border border-divider bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      className={cn(CONTROL, "h-9 font-mono")}
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">SAOD benefits</span>
                  <input
                    type="number"
                    step="any"
                    value={saodBenefits}
                    onChange={(e) => setSaodBenefits(e.target.value)}
                    placeholder="e.g. 975"
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Package benefits</span>
                  <input
                    type="number"
                    step="any"
                    value={packageBenefits}
                    onChange={(e) => setPackageBenefits(e.target.value)}
                    placeholder="e.g. 499"
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">PA to Owner (₹)</span>
                  <input
                    type="number"
                    step="any"
                    value={paToOwner}
                    onChange={(e) => setPaToOwner(e.target.value)}
                    placeholder="e.g. 320"
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Brochure / Document URL</span>
                  <input
                    type="url"
                    value={brochureUrl}
                    onChange={(e) => setBrochureUrl(e.target.value)}
                    placeholder="https://…"
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
              </div>

              <div className="space-y-2 border-t border-divider pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">Branch addresses</span>
                  <button
                    type="button"
                    onClick={() => setAddresses((prev) => [...prev, { city: "", address: "" }])}
                    className="inline-flex items-center gap-1 rounded-control bg-surface-muted px-2 py-1 text-[11px] font-medium text-ink hover:bg-accent-soft"
                  >
                    <Plus size={12} />
                    Add branch
                  </button>
                </div>

                {addresses.map((addr, idx) => (
                  <div key={idx} className="grid grid-cols-[120px_1fr_auto] gap-2 items-center">
                    <input
                      type="text"
                      value={addr.city}
                      onChange={(e) =>
                        setAddresses((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, city: e.target.value.toUpperCase() } : item)),
                        )
                      }
                      placeholder="CITY"
                      className={cn(CONTROL, "h-8 uppercase")}
                    />
                    <input
                      type="text"
                      value={addr.address}
                      onChange={(e) =>
                        setAddresses((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, address: e.target.value } : item)),
                        )
                      }
                      placeholder="Full branch address"
                      className={cn(CONTROL, "h-8")}
                    />
                    <button
                      type="button"
                      onClick={() => setAddresses((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-control p-1.5 text-ink-muted hover:text-negative"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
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
                  {editing ? "Save changes" : "Create company"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
