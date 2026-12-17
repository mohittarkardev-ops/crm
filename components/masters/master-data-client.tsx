"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import * as XLSX from "xlsx";
import { ArrowRightLeft, Download, FileSpreadsheet, Flame, Pencil, Plus, Search, Trash2, UploadCloud, X } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CustomSelect } from "@/components/ui/custom-select";
import { DatePicker } from "@/components/ui/date-picker";
import { CONTROL } from "@/components/ui/field";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import { bulkDeleteMasterData, deleteMasterDataRecord, importMasterDataRows, saveMasterDataRecord } from "@/lib/actions/masters";
import { exportMasterSheet, MasterBulkActions, useMasterSelection } from "@/components/masters/master-bulk-tools";
import { cn } from "@/lib/cn";
import type { MasterDataRow, MasterDropdownBundle, MasterModelVariantRow } from "@/lib/data/masters";
import { formatDate, formatINR } from "@/lib/format";
import { resolveModelDefaults } from "@/lib/vehicle-catalog";

export function MasterDataClient({
  initialRows,
  dropdowns,
  modelVariants,
  canManage,
}: {
  initialRows: MasterDataRow[];
  dropdowns: MasterDropdownBundle;
  modelVariants: MasterModelVariantRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MasterDataRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [hotOnly, setHotOnly] = useState(false);

  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  useEffect(() => {
    setPage(1);
  }, [query, cityFilter, hotOnly]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (hotOnly && !r.is_hot) return false;
      if (cityFilter && (r.city ?? "").toUpperCase() !== cityFilter) return false;
      if (!q) return true;
      return (
        r.registration_no.toLowerCase().includes(q) ||
        (r.owner_name ?? "").toLowerCase().includes(q) ||
        (r.contact_number ?? "").toLowerCase().includes(q) ||
        (r.allocated_to_user ?? "").toLowerCase().includes(q) ||
        (r.manufacturer_name ?? "").toLowerCase().includes(q) ||
        (r.model ?? "").toLowerCase().includes(q) ||
        (r.insurance_company_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, query, cityFilter, hotOnly]);

  const visibleRows = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  );
  const sel = useMasterSelection(filtered, visibleRows);

  const modelOptions = useMemo(() => {
    const mfg = String(form.manufacturer_name ?? "").trim().toLowerCase();
    const list = modelVariants.filter((m) => !mfg || m.make.toLowerCase() === mfg);
    const unique = Array.from(new Set(list.map((m) => m.model))).sort();
    return unique.map((m) => ({ value: m, label: m }));
  }, [modelVariants, form.manufacturer_name]);

  const variantOptions = useMemo(() => {
    const mfg = String(form.manufacturer_name ?? "").trim().toLowerCase();
    const mod = String(form.model ?? "").trim().toLowerCase();
    const list = modelVariants.filter(
      (m) => (!mfg || m.make.toLowerCase() === mfg) && (!mod || m.model.toLowerCase() === mod) && m.variant,
    );
    const unique = Array.from(new Set(list.map((m) => m.variant))).sort();
    return unique.map((v) => ({ value: v, label: v }));
  }, [modelVariants, form.manufacturer_name, form.model]);

  function openNew() {
    setForm({
      is_hot: false,
      add_pa_to_owner: false,
      electrical_acc: 0,
      non_electrical_acc: 0,
      third_party_premium: 0,
      cng_kit_tp: 0,
      pa_to_driver: 0,
      pa_to_unnamed_passenger_driver: 0,
      pa_to_owner: 0,
      previous_claim_amount: 0,
      previous_ncb: 0,
      addon_rate: 0,
    });
    setModalOpen(true);
  }

  function openEdit(row: MasterDataRow) {
    setForm({ ...row });
    setModalOpen(true);
  }

  function setField(key: string, value: unknown) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await saveMasterDataRecord(form);
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to save record.", "error");
      return;
    }
    toast(res.message ?? "Saved.");
    setModalOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteMasterDataRecord(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "Deleted.");
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      const res = await importMasterDataRows(json);
      if (!res.ok) {
        toast(res.error ?? "Import failed.", "error");
      } else {
        toast(res.message ?? "Imported.");
        router.refresh();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not read file.", "error");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleBulkDelete() {
    setBulkDeleting(true);
    const res = await bulkDeleteMasterData(Array.from(sel.selectedIds));
    setBulkDeleting(false);
    if (!res.ok) {
      toast(res.error ?? "Bulk delete failed.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => !sel.selectedIds.has(r.id)));
    sel.clearSelection();
    toast(res.message ?? "Deleted.");
  }

  function handleExportCsv() {
    const source = sel.selectedIds.size > 0 ? filtered.filter((r) => sel.selectedIds.has(r.id)) : filtered;
    exportMasterSheet(source as unknown as Record<string, unknown>[], "master-data", "MasterData");
    toast(`Exported ${source.length} master data record(s).`);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Master Data (Ecosystem Repository)</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                46-column central vehicle &amp; policy repository powered by standardized Master dropdowns.
              </p>
            </div>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/import" className={buttonStyles("secondary", "h-9 px-3 text-xs")}>
                <ArrowRightLeft size={14} />
                Data Transfer
              </Link>
              <Button type="button" variant="secondary" className="h-9 px-3 text-xs" onClick={handleExportCsv}>
                <Download size={14} />
                Export CSV
              </Button>
              {canManage && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="hidden"
                    onChange={(e) => void handleFileSelect(e)}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-9 px-3 text-xs"
                    loading={importing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadCloud size={14} />
                    Import CSV / Excel
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-9 px-3 text-xs"
                    onClick={() => {
                      exportMasterSheet(
                        [
                          {
                            registration_no: "GJ03AB1234",
                            owner_name: "RAJESH PATEL",
                            contact_number: "9876543210",
                            permanent_address: "150 FEET RING ROAD, RAJKOT",
                            city: "RAJKOT",
                            manufacturer_name: "MARUTI",
                            model: "SWIFT",
                            fuel_type: "PETROL",
                            insurance_company_name: "TATA AIG GENERAL INSURANCE CO LTD",
                            policy_type: "Package",
                            insurance_type: "Renewal",
                            policy_number: "POL123456789",
                            insurance_due_date: "2026-12-31",
                            idv: 480000,
                            ncb: 20,
                            discount: 65,
                            allocated_to_user: "Telecaller 1",
                          },
                        ],
                        "master-data-sample",
                        "MasterDataSample",
                      );
                      toast("Sample Master Data template downloaded.");
                    }}
                    title="Download sample Excel template"
                  >
                    <FileSpreadsheet size={14} />
                    Sample File
                  </Button>
                  <Button type="button" variant="primary" className="h-9 px-3.5 text-xs" onClick={openNew}>
                    <Plus size={14} />
                    Add record
                  </Button>
                </>
              )}
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search reg no, owner, mobile, model…"
                className={cn(CONTROL, "h-9 pl-8 text-xs")}
              />
            </div>

            <div className="w-44">
              <CustomSelect
                value={cityFilter}
                onChange={setCityFilter}
                options={[
                  { value: "", label: "All cities" },
                  ...dropdowns.cities.map((c) => ({ value: c.name, label: `${c.name} (${c.rtoCode})` })),
                ]}
                className="h-9 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => setHotOnly((v) => !v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-control border px-3 text-xs font-medium transition-colors",
                hotOnly
                  ? "border-accent-strong bg-accent text-ink"
                  : "border-divider bg-surface-strong text-ink-muted hover:text-ink",
              )}
            >
              <Flame size={13} />
              Hot leads
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <MasterBulkActions
              canManage={canManage}
              selectedCount={sel.selectedIds.size}
              filteredCount={filtered.length}
              onSelectAllFiltered={sel.selectAllFiltered}
              onClearSelection={sel.clearSelection}
              onBulkDelete={handleBulkDelete}
              onExport={handleExportCsv}
              deleting={bulkDeleting}
            />
            <span className="text-xs text-ink-muted tabular-nums">
              {filtered.length} of {rows.length} records
            </span>
          </div>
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
                      aria-label="Select all visible"
                    />
                  </th>
                )}
                <th className="py-2.5 pr-4 font-medium">Reg. No</th>
                <th className="py-2.5 pr-4 font-medium">Owner</th>
                <th className="py-2.5 pr-4 font-medium">Contact</th>
                <th className="py-2.5 pr-4 font-medium">Allocated</th>
                <th className="py-2.5 pr-4 font-medium">City</th>
                <th className="py-2.5 pr-4 font-medium">Vehicle</th>
                <th className="py-2.5 pr-4 font-medium">Fuel</th>
                <th className="py-2.5 pr-4 font-medium">Insurer</th>
                <th className="py-2.5 pr-4 font-medium">Due Date</th>
                <th className="py-2.5 pr-4 font-medium text-right">IDV</th>
                <th className="py-2.5 pr-4 font-medium">Policy Type</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {canManage && <th className="py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 14 : 12} className="py-10 text-center text-ink-muted">
                    No master data records found. Click &ldquo;Import CSV / Excel&rdquo; to upload your 46-column sheet.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                    {canManage && (
                      <td className="py-2.5 pr-3">
                        <input
                          type="checkbox"
                          checked={sel.selectedIds.has(row.id)}
                          onChange={() => sel.toggleOne(row.id)}
                          aria-label={`Select ${row.registration_no}`}
                        />
                      </td>
                    )}
                    <td className="py-2.5 pr-4 font-mono font-bold text-ink">
                      <span className="inline-flex items-center gap-1.5">
                        {row.is_hot && <Flame size={12} className="text-negative" />}
                        {row.registration_no}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-ink max-w-[180px] truncate">{row.owner_name || "—"}</td>
                    <td className="py-2.5 pr-4 tabular-nums text-ink-muted">{row.contact_number || "—"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">{row.allocated_to_user || "—"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">{row.city || "—"}</td>
                    <td className="py-2.5 pr-4 text-ink">
                      {[row.manufacturer_name, row.model, row.variant].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted">{row.fuel_type || "—"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted max-w-[180px] truncate">
                      {row.insurance_company_name || "—"}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-ink">
                      {row.insurance_due_date ? formatDate(row.insurance_due_date) : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-ink">
                      {row.idv !== null ? formatINR(row.idv) : "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      {row.policy_type ? <Chip tone="neutral">{row.policy_type}</Chip> : "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      {row.renewal_status ? <Chip tone="accent">{row.renewal_status}</Chip> : "—"}
                    </td>
                    {canManage && (
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                            title="Edit record"
                          >
                            <Pencil size={14} />
                          </button>
                          <ConfirmButton
                            title="Delete record?"
                            ariaLabel="Delete record"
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
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                {form.id ? `Edit Master Record · ${form.registration_no}` : "Add Master Data Record"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5 text-xs">
              {/* Group 1: Owner & Allocation */}
              <div className="space-y-2.5">
                <h4 className="font-semibold text-ink border-b border-divider pb-1">Owner &amp; Allocation</h4>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Registration No *</span>
                    <input
                      type="text"
                      required
                      value={String(form.registration_no ?? "")}
                      onChange={(e) => setField("registration_no", e.target.value.toUpperCase())}
                      className={cn(CONTROL, "h-9 font-mono uppercase")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Owner Name</span>
                    <input
                      type="text"
                      value={String(form.owner_name ?? "")}
                      onChange={(e) => setField("owner_name", e.target.value)}
                      className={cn(CONTROL, "h-9")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Allocated To User</span>
                    <input
                      type="text"
                      value={String(form.allocated_to_user ?? "")}
                      onChange={(e) => setField("allocated_to_user", e.target.value)}
                      className={cn(CONTROL, "h-9")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Contact Number</span>
                    <input
                      type="text"
                      value={String(form.contact_number ?? "")}
                      onChange={(e) => setField("contact_number", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Alternate Mobile</span>
                    <input
                      type="text"
                      value={String(form.alternate_mobile ?? "")}
                      onChange={(e) => setField("alternate_mobile", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">City</span>
                    <CustomSelect
                      value={String(form.city ?? "")}
                      onChange={(v) => setField("city", v)}
                      searchable
                      options={[
                        { value: "", label: "Select city" },
                        ...dropdowns.cities.map((c) => ({ value: c.name, label: `${c.name} (${c.rtoCode})` })),
                      ]}
                    />
                  </div>
                  <label className="flex flex-col gap-1 sm:col-span-3">
                    <span className="font-medium text-ink-muted">Permanent Address</span>
                    <input
                      type="text"
                      value={String(form.permanent_address ?? "")}
                      onChange={(e) => setField("permanent_address", e.target.value)}
                      className={cn(CONTROL, "h-9")}
                    />
                  </label>
                </div>
              </div>

              {/* Group 2: Vehicle Master Dropdowns */}
              <div className="space-y-2.5">
                <h4 className="font-semibold text-ink border-b border-divider pb-1">Vehicle Details</h4>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Manufacturer</span>
                    <CustomSelect
                      value={String(form.manufacturer_name ?? "")}
                      onChange={(v) => {
                        setField("manufacturer_name", v);
                        setField("model", "");
                        setField("variant", "");
                      }}
                      searchable
                      options={[
                        { value: "", label: "Select manufacturer" },
                        ...dropdowns.manufacturers.map((m) => ({ value: m, label: m })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Model</span>
                    <CustomSelect
                      value={String(form.model ?? "")}
                      onChange={(v) => {
                        setField("model", v);
                        setField("variant", "");
                        if (!v) return;
                        const resolved = resolveModelDefaults(modelVariants, {
                          model: v,
                          make: String(form.manufacturer_name ?? ""),
                          availableMakes: dropdowns.manufacturers,
                          availableFuels: dropdowns.fuelTypes,
                        });
                        if (!form.manufacturer_name && resolved.make) setField("manufacturer_name", resolved.make);
                        if (resolved.fuel) setField("fuel_type", resolved.fuel);
                        if (resolved.cubicCapacity && !form.cubic_capacity) {
                          setField("cubic_capacity", resolved.cubicCapacity);
                        }
                      }}
                      searchable
                      options={[{ value: "", label: "Select model" }, ...modelOptions]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Variant</span>
                    <CustomSelect
                      value={String(form.variant ?? "")}
                      onChange={(v) => {
                        setField("variant", v);
                        if (!v) return;
                        const resolved = resolveModelDefaults(modelVariants, {
                          model: String(form.model ?? ""),
                          make: String(form.manufacturer_name ?? ""),
                          variant: v,
                          availableMakes: dropdowns.manufacturers,
                          availableFuels: dropdowns.fuelTypes,
                        });
                        if (resolved.fuel) setField("fuel_type", resolved.fuel);
                        if (resolved.cubicCapacity && !form.cubic_capacity) {
                          setField("cubic_capacity", resolved.cubicCapacity);
                        }
                      }}
                      searchable
                      options={[{ value: "", label: "Select variant" }, ...variantOptions]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Fuel Type</span>
                    <CustomSelect
                      value={String(form.fuel_type ?? "")}
                      onChange={(v) => setField("fuel_type", v)}
                      options={[
                        { value: "", label: "Select fuel" },
                        ...dropdowns.fuelTypes.map((f) => ({ value: f, label: f })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Date of Registration</span>
                    <DatePicker
                      value={String(form.date_of_registration ?? "")}
                      onChange={(v) => setField("date_of_registration", v)}
                      maxToday
                      placeholder="Select reg. date"
                      className="h-9 text-xs"
                    />
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">YOM</span>
                    <input
                      type="number"
                      value={String(form.yom ?? "")}
                      onChange={(e) => setField("yom", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Cubic Capacity</span>
                    <input
                      type="number"
                      value={String(form.cubic_capacity ?? "")}
                      onChange={(e) => setField("cubic_capacity", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Vehicle Age</span>
                    <input
                      type="number"
                      value={String(form.vehicle_age ?? "")}
                      onChange={(e) => setField("vehicle_age", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-medium text-ink-muted">Chassis No</span>
                    <input
                      type="text"
                      value={String(form.chassis_no ?? "")}
                      onChange={(e) => setField("chassis_no", e.target.value.toUpperCase())}
                      className={cn(CONTROL, "h-9 font-mono uppercase")}
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-medium text-ink-muted">Engine No</span>
                    <input
                      type="text"
                      value={String(form.engine_no ?? "")}
                      onChange={(e) => setField("engine_no", e.target.value.toUpperCase())}
                      className={cn(CONTROL, "h-9 font-mono uppercase")}
                    />
                  </label>
                </div>
              </div>

              {/* Group 3: Policy & Insurer Dropdowns */}
              <div className="space-y-2.5">
                <h4 className="font-semibold text-ink border-b border-divider pb-1">Policy &amp; Valuation</h4>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-medium text-ink-muted">Insurance Company</span>
                    <CustomSelect
                      value={String(form.insurance_company_name ?? "")}
                      onChange={(v) => setField("insurance_company_name", v)}
                      searchable
                      options={[
                        { value: "", label: "Select company" },
                        ...dropdowns.companies.map((c) => ({ value: c, label: c })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Policy Type</span>
                    <CustomSelect
                      value={String(form.policy_type ?? "")}
                      onChange={(v) => setField("policy_type", v)}
                      options={[
                        { value: "", label: "Select type" },
                        ...dropdowns.policyTypes.map((p) => ({ value: p, label: p })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Insurance Type</span>
                    <CustomSelect
                      value={String(form.insurance_type ?? "")}
                      onChange={(v) => setField("insurance_type", v)}
                      options={[
                        { value: "", label: "Select insurance type" },
                        ...dropdowns.insuranceTypes.map((i) => ({ value: i, label: i })),
                      ]}
                    />
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Policy Number</span>
                    <input
                      type="text"
                      value={String(form.policy_number ?? "")}
                      onChange={(e) => setField("policy_number", e.target.value)}
                      className={cn(CONTROL, "h-9")}
                    />
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Insurance Due Date</span>
                    <DatePicker
                      value={String(form.insurance_due_date ?? "")}
                      onChange={(v) => setField("insurance_due_date", v)}
                      placeholder="Select due date"
                      className="h-9 text-xs"
                    />
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">IDV (₹)</span>
                    <input
                      type="number"
                      step="any"
                      value={String(form.idv ?? "")}
                      onChange={(e) => setField("idv", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">NCB (%)</span>
                    <CustomSelect
                      value={String(form.ncb ?? "")}
                      onChange={(v) => setField("ncb", v)}
                      options={[
                        { value: "", label: "Select NCB" },
                        ...dropdowns.ncbs.map((n) => {
                          const clean = n.replace(/%/g, "").trim();
                          return { value: clean, label: n.includes("%") ? n : `${clean}%` };
                        }),
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Renewal Status</span>
                    <CustomSelect
                      value={String(form.renewal_status ?? "")}
                      onChange={(v) => setField("renewal_status", v)}
                      options={[
                        { value: "", label: "Select status" },
                        ...dropdowns.statuses.map((s) => ({ value: s, label: s })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">AddOn Plan</span>
                    <CustomSelect
                      value={String(form.addon_plan ?? "")}
                      onChange={(v) => setField("addon_plan", v)}
                      options={[
                        { value: "", label: "None" },
                        ...dropdowns.addonPlans.map((p) => ({ value: p, label: p })),
                      ]}
                    />
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Discount (%)</span>
                    <input
                      type="number"
                      step="any"
                      value={String(form.discount ?? "")}
                      onChange={(e) => setField("discount", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Fix Premium (₹)</span>
                    <input
                      type="number"
                      step="any"
                      value={String(form.fix_premium ?? "")}
                      onChange={(e) => setField("fix_premium", e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                </div>

                <div className="flex items-center gap-6 pt-1">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.is_hot)}
                      onChange={(e) => setField("is_hot", e.target.checked)}
                    />
                    <span className="font-medium text-ink">HOT lead</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.add_pa_to_owner)}
                      onChange={(e) => setField("add_pa_to_owner", e.target.checked)}
                    />
                    <span className="font-medium text-ink">Add PA to Owner</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  {form.id ? "Save changes" : "Add record"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
