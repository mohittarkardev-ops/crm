"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calculator, ExternalLink, Flame, MessageSquareText, Scale, Search, Upload, X } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { DatePicker } from "@/components/ui/date-picker";
import { CONTROL } from "@/components/ui/field";
import { InsurerLogo } from "@/components/ui/insurer-logo";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import { getLeadKycUrl, saveLeadFollowupWithKyc } from "@/lib/actions/rate-matrices";
import { cn } from "@/lib/cn";
import { todayIST } from "@/lib/dates";
import type { MasterCompanyRow, MasterDropdownBundle } from "@/lib/data/masters";
import type { ExtendedMasterDataRow } from "@/lib/data/rate-matrices";
import { formatDate, formatINR } from "@/lib/format";
import {
  calculateMotorQuote,
  matchAddonRate,
  matchDiscountRange,
  type AddonRateRule,
  type DiscountRule,
} from "@/lib/quote-calculator";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "today", label: "Today Due" },
  { key: "new", label: "New" },
  { key: "hot", label: "Hot" },
  { key: "positive", label: "Positive" },
  { key: "quote sent", label: "Quote Sent" },
  { key: "converted", label: "Converted" },
  { key: "lost", label: "Lost" },
];

export function LeadsClient({
  initialRows,
  dropdowns,
  companies,
  addonRates,
  discountRules,
}: {
  initialRows: ExtendedMasterDataRow[];
  dropdowns: MasterDropdownBundle;
  companies: MasterCompanyRow[];
  addonRates: AddonRateRule[];
  discountRules: DiscountRule[];
}) {
  const [rows, setRows] = useState<ExtendedMasterDataRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => {
    setPage(1);
  }, [tab, query, dueFrom, dueTo, cityFilter]);

  // Remark modal state
  const [remarkRow, setRemarkRow] = useState<ExtendedMasterDataRow | null>(null);
  const [statusVal, setStatusVal] = useState("New");
  const [remarkVal, setRemarkVal] = useState("");
  const [isHot, setIsHot] = useState(false);
  const [prevClaim, setPrevClaim] = useState("");
  const [prevNcb, setPrevNcb] = useState("");
  const [prevPremium, setPrevPremium] = useState("");
  const [altMobile, setAltMobile] = useState("");
  const [paymentLink, setPaymentLink] = useState("");
  const [paymentMode, setPaymentMode] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [kycFile, setKycFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  // Multi-insurer comparison modal state
  const [compareRow, setCompareRow] = useState<ExtendedMasterDataRow | null>(null);
  const [cmpPlan, setCmpPlan] = useState("ZCE");
  const [cmpNcb, setCmpNcb] = useState("20");

  const today = todayIST();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === "today" && r.insurance_due_date !== today) return false;
      if (tab === "hot" && !r.is_hot && (r.renewal_status ?? "").toLowerCase() !== "hot") return false;
      if (tab !== "all" && tab !== "today" && tab !== "hot") {
        if ((r.renewal_status ?? "New").toLowerCase() !== tab) return false;
      }
      if (dueFrom && (!r.insurance_due_date || r.insurance_due_date < dueFrom)) return false;
      if (dueTo && (!r.insurance_due_date || r.insurance_due_date > dueTo)) return false;
      if (cityFilter && (r.city ?? "").toUpperCase() !== cityFilter) return false;
      if (!q) return true;
      return (
        r.registration_no.toLowerCase().includes(q) ||
        (r.owner_name ?? "").toLowerCase().includes(q) ||
        (r.contact_number ?? "").toLowerCase().includes(q) ||
        (r.remark ?? "").toLowerCase().includes(q) ||
        (r.model ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, tab, query, dueFrom, dueTo, cityFilter, today]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const comparisons = useMemo(() => {
    if (!compareRow) return [];
    const NON_MOTOR_RE =
      /\b(life|health|mediclaim|lic of india|manipalcigna|niva bupa|star health|agriculture|ecgc|reinsurance|gic re)\b/i;
    const activeCompanies = companies.filter(
      (c) =>
        c.is_active &&
        (!NON_MOTOR_RE.test(c.name) || Number(c.saod_benefits ?? 0) > 0 || Number(c.package_benefits ?? 0) > 0),
    );
    const idv = Number(compareRow.idv ?? 0);
    const tariff = Number(compareRow.tariff_rate ?? 3.191);
    const ncbNum = Number(cmpNcb) || 0;
    const age = Number(compareRow.vehicle_age ?? 1);
    const polType = compareRow.policy_type || "SAOD";
    const isSaod = polType.toUpperCase() === "SAOD";

    return activeCompanies
      .map((c) => {
        const range = matchDiscountRange(discountRules, {
          companyName: c.name,
          manufacturer: compareRow.manufacturer_name,
          model: compareRow.model,
          fuelType: compareRow.fuel_type,
          city: compareRow.city,
          ncb: ncbNum,
          vehicleAge: age,
        });
        const addonRate = matchAddonRate(addonRates, {
          companyName: c.name,
          addonPlan: cmpPlan,
          manufacturer: compareRow.manufacturer_name,
          model: compareRow.model,
          fuelType: compareRow.fuel_type,
          city: compareRow.city,
          ncb: ncbNum,
          vehicleAge: age,
        });
        const fixedBenefit = isSaod ? Number(c.saod_benefits ?? 0) : Number(c.package_benefits ?? 0);
        const calc = calculateMotorQuote({
          idv,
          cngIdv: Number(compareRow.cng_idv ?? 0),
          fuelType: compareRow.fuel_type,
          tariffRate: tariff,
          discountPercent: range.maxDiscount || 75,
          ncbPercent: ncbNum,
          addonRatePercent: addonRate,
          fixedBenefit,
          policyType: polType,
          gstPercent: Number(compareRow.gst_percent ?? 18),
          electricalAcc: Number(compareRow.electrical_acc ?? 0),
          nonElectricalAcc: Number(compareRow.non_electrical_acc ?? 0),
          thirdPartyPremium: Number(compareRow.third_party_premium ?? 0),
          cngKitTp: Number(compareRow.cng_kit_tp ?? 0),
          paToDriver: Number(compareRow.pa_to_driver ?? 0),
          paToUnnamedPassenger: Number(compareRow.pa_to_unnamed_passenger_driver ?? 0),
          paToOwner: Number(compareRow.pa_to_owner ?? c.pa_to_owner ?? 0),
          addPaToOwner: compareRow.add_pa_to_owner,
        });
        return {
          company: c,
          minDiscount: range.minDiscount,
          maxDiscount: range.maxDiscount,
          addonRate,
          calc,
        };
      })
      .sort((a, b) => a.calc.finalPayablePremium - b.calc.finalPayablePremium);
  }, [compareRow, companies, addonRates, discountRules, cmpPlan, cmpNcb]);

  function openRemarkModal(r: ExtendedMasterDataRow) {
    const extra = (r.extra_data && typeof r.extra_data === "object" ? r.extra_data : {}) as Record<string, unknown>;
    setRemarkRow(r);
    setStatusVal(r.renewal_status || "New");
    setRemarkVal(r.remark ?? "");
    setIsHot(Boolean(r.is_hot));
    setPrevClaim(r.previous_claim_amount !== null ? String(r.previous_claim_amount) : "0");
    setPrevNcb(r.previous_ncb !== null ? String(r.previous_ncb) : "0");
    setPrevPremium(r.previous_year_premium !== null ? String(r.previous_year_premium) : "");
    setAltMobile(r.alternate_mobile ?? "");
    setPaymentLink(r.payment_link ?? "");
    setPaymentMode(typeof extra.payment_mode === "string" ? extra.payment_mode : "");
    setPaymentDate(typeof extra.payment_date === "string" ? extra.payment_date : r.cheque_received_date ?? "");
    setKycFile(null);
  }

  async function handleSaveRemark(e: React.FormEvent) {
    e.preventDefault();
    if (!remarkRow) return;
    setBusy(true);
    const fd = new FormData();
    fd.set("id", remarkRow.id);
    fd.set("renewal_status", statusVal);
    fd.set("remark", remarkVal);
    fd.set("is_hot", String(isHot));
    fd.set("previous_claim_amount", prevClaim !== "" ? prevClaim : "0");
    fd.set("previous_ncb", prevNcb !== "" ? prevNcb : "0");
    if (prevPremium !== "") fd.set("previous_year_premium", prevPremium);
    fd.set("alternate_mobile", altMobile);
    fd.set("payment_link", paymentLink);
    fd.set("payment_mode", paymentMode);
    fd.set("payment_date", paymentDate);
    if (kycFile) fd.set("kyc_document", kycFile);

    const res = await saveLeadFollowupWithKyc(fd);
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to update remark.", "error");
      return;
    }
    setRows((prev) =>
      prev.map((item) =>
        item.id === remarkRow.id
          ? {
              ...item,
              renewal_status: statusVal,
              remark: remarkVal,
              is_hot: isHot,
              ...(res.extra_data ? { extra_data: res.extra_data } : {}),
              ...(statusVal.trim().toLowerCase() === "converted" && paymentDate
                ? { cheque_received_date: paymentDate }
                : {}),
            }
          : item,
      ),
    );
    toast(res.message ?? "Updated.");
    setRemarkRow(null);
  }

  async function handleViewKyc(id: string) {
    const res = await getLeadKycUrl(id);
    if (!res.ok || !res.url) {
      toast(res.error ?? "Could not open KYC document.", "error");
      return;
    }
    window.open(res.url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Leads &amp; Follow-up Desk</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Compare multi-insurer rates, generate branded quotations, and track telecaller follow-ups.
              </p>
            </div>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/masters/data" className={buttonStyles("secondary", "h-9 px-3 text-xs whitespace-nowrap")}>
                Manage in Master Data
              </Link>
              <Link href="/quotes/generator" className={buttonStyles("primary", "h-9 px-3.5 text-xs whitespace-nowrap")}>
                <Calculator size={14} />
                New Live Quote
              </Link>
            </div>
          }
        />

        {/* Status Tabs */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-divider pb-3">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "rounded-control px-3 py-1.5 text-xs font-medium transition-colors",
                tab === t.key ? "bg-accent text-ink font-semibold" : "text-ink-muted hover:bg-surface-muted hover:text-ink",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search reg no, owner, remark…"
                className={cn(CONTROL, "h-9 pl-8 text-xs")}
              />
            </div>

            <div className="w-36">
              <DatePicker
                value={dueFrom}
                onChange={setDueFrom}
                placeholder="Due from"
                className="h-9 text-xs"
              />
            </div>
            <div className="w-36">
              <DatePicker
                value={dueTo}
                onChange={setDueTo}
                placeholder="Due to"
                className="h-9 text-xs"
              />
            </div>

            <div className="w-40">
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
          </div>

          <span className="text-xs text-ink-muted tabular-nums">{filtered.length} leads</span>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
                <th className="py-2.5 pr-4 font-medium">Actions</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium">Reg. No</th>
                <th className="py-2.5 pr-4 font-medium">Due Date</th>
                <th className="py-2.5 pr-4 font-medium">Owner</th>
                <th className="py-2.5 pr-4 font-medium">Vehicle</th>
                <th className="py-2.5 pr-4 font-medium">Insurer</th>
                <th className="py-2.5 pr-4 font-medium text-right">IDV</th>
                <th className="py-2.5 pr-4 font-medium">Allocated</th>
                <th className="py-2.5 pr-4 font-medium">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-ink-muted">
                    No leads match this filter.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                    <td className="py-2.5 pr-4">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCompareRow(r);
                            setCmpPlan(r.addon_plan || dropdowns.addonPlans[0] || "ZCE");
                            setCmpNcb(String(r.ncb ?? 20));
                          }}
                          title="Compare insurers"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <Scale size={14} />
                        </button>
                        <Link
                          href={`/leads/${r.id}/quote`}
                          title="Open quote calculator"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-accent-soft hover:text-ink"
                        >
                          <Calculator size={14} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openRemarkModal(r)}
                          title="Edit follow-up & remark"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <MessageSquareText size={14} />
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <Chip tone={r.is_hot ? "negative" : "accent"}>{r.renewal_status || "New"}</Chip>
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-bold text-ink">
                      <span className="inline-flex items-center gap-1">
                        {r.is_hot && <Flame size={12} className="text-negative" />}
                        {r.registration_no}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-ink">
                      {r.insurance_due_date ? formatDate(r.insurance_due_date) : "—"}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-ink max-w-[160px] truncate">{r.owner_name || "—"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">
                      {[r.manufacturer_name, r.model].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted max-w-[160px] truncate">
                      {r.quoted_company || r.insurance_company_name || "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-ink">
                      {r.idv !== null ? formatINR(r.idv) : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted">{r.allocated_to_user || "Unassigned"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted max-w-[180px] truncate">{r.remark || "—"}</td>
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

      {/* Multi-Insurer Comparison Modal */}
      {compareRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Multi-Insurer Comparison · {compareRow.registration_no}
                </h3>
                <p className="text-xs text-ink-muted">
                  {[compareRow.manufacturer_name, compareRow.model, compareRow.variant, compareRow.fuel_type]
                    .filter(Boolean)
                    .join(" · ")}{" "}
                  · IDV {compareRow.idv ? formatINR(compareRow.idv) : "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareRow(null)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 text-xs sm:w-96">
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">AddOn Plan</span>
                <CustomSelect
                  value={cmpPlan}
                  onChange={setCmpPlan}
                  searchable
                  options={(dropdowns.addonPlans.length > 0 ? dropdowns.addonPlans : ["ZCE"]).map((p) => ({
                    value: p,
                    label: p,
                  }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">NCB (%)</span>
                <CustomSelect
                  value={cmpNcb}
                  onChange={setCmpNcb}
                  options={dropdowns.ncbs.map((n) => {
                    const clean = n.replace(/%/g, "").trim();
                    return { value: clean, label: n.includes("%") ? n : `${clean}%` };
                  })}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
                    <th className="py-2 pr-4 font-medium">Company</th>
                    <th className="py-2 pr-4 font-medium text-right">Discount Range</th>
                    <th className="py-2 pr-4 font-medium text-right">AddOn Rate</th>
                    <th className="py-2 pr-4 font-medium text-right">Final Premium</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {comparisons.map((item) => (
                    <tr key={item.company.id} className="hover:bg-surface-muted/40 whitespace-nowrap">
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2">
                          <InsurerLogo name={item.company.name} logoUrl={item.company.logo_url} size="sm" />
                          <span className="font-semibold text-ink">{item.company.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-ink-muted">
                        {item.minDiscount}% – {item.maxDiscount}%
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-ink-muted">{item.addonRate}%</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums font-bold text-ink">
                        {formatINR(item.calc.finalPayablePremium)}
                      </td>
                      <td className="py-2.5 text-right">
                        <Link
                          href={`/leads/${compareRow.id}/quote?company=${encodeURIComponent(item.company.name)}`}
                          className="inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-control bg-accent px-3 text-xs font-semibold text-ink transition-colors hover:bg-accent-strong"
                        >
                          Open quote
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Edit Remark / Follow-up Modal */}
      {remarkRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                Follow-up &amp; Remark · {remarkRow.registration_no}
              </h3>
              <button
                type="button"
                onClick={() => setRemarkRow(null)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveRemark} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Status</span>
                  <CustomSelect
                    value={statusVal}
                    onChange={setStatusVal}
                    options={dropdowns.statuses.map((s) => ({ value: s, label: s }))}
                  />
                </div>
                <label className="flex items-center gap-2 pt-5">
                  <input type="checkbox" checked={isHot} onChange={(e) => setIsHot(e.target.checked)} />
                  <span className="font-semibold text-ink">Mark as HOT lead</span>
                </label>
                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Call Remark</span>
                  <textarea
                    rows={2}
                    value={remarkVal}
                    onChange={(e) => setRemarkVal(e.target.value)}
                    placeholder="Customer response, callback time…"
                    className={cn(CONTROL, "py-2")}
                  />
                </label>
                {statusVal.trim().toLowerCase() === "converted" && (
                  <>
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-ink-muted">Mode of Payment *</span>
                      <CustomSelect
                        value={paymentMode}
                        onChange={setPaymentMode}
                        placeholder="Select mode…"
                        options={[
                          { value: "Cash", label: "Cash" },
                          { value: "Cheque", label: "Cheque" },
                          { value: "Online", label: "Online" },
                        ]}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-ink-muted">Date of Payment *</span>
                      <DatePicker value={paymentDate} onChange={setPaymentDate} />
                    </div>
                    <div className="flex flex-col gap-1.5 col-span-2">
                      <span className="font-medium text-ink-muted">
                        KYC Document (JPG / PDF) · Saved for {remarkRow.registration_no}
                      </span>
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-control border border-dashed border-divider bg-surface-muted/40 px-3 py-2 text-xs hover:border-ink-muted">
                        <span className="inline-flex items-center gap-2 truncate text-ink">
                          <Upload size={14} className="shrink-0 text-ink-muted" />
                          {kycFile ? kycFile.name : "Choose JPG or PDF file…"}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.pdf,image/jpeg,application/pdf"
                          className="sr-only"
                          onChange={(e) => setKycFile(e.target.files?.[0] ?? null)}
                        />
                        <span className="shrink-0 rounded-control bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted shadow-xs">
                          Browse
                        </span>
                      </label>
                      {typeof (remarkRow.extra_data as Record<string, unknown> | null)?.kyc_document_name === "string" && (
                        <div className="flex items-center justify-between rounded-control bg-surface-muted/60 px-2.5 py-1.5 text-[11px]">
                          <span className="truncate text-ink-muted">
                            Saved KYC:{" "}
                            <strong className="text-ink">
                              {String((remarkRow.extra_data as Record<string, unknown>).kyc_document_name)}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleViewKyc(remarkRow.id)}
                            className="inline-flex shrink-0 items-center gap-1 font-medium text-ink hover:underline"
                          >
                            <ExternalLink size={12} />
                            View
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {statusVal.trim().toLowerCase() !== "converted" &&
                  (remarkRow.insurance_type ?? "").trim().toLowerCase() === "renewal" && (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="font-medium text-ink-muted">Previous Year Premium (₹)</span>
                      <input
                        type="number"
                        value={prevPremium}
                        onChange={(e) => setPrevPremium(e.target.value)}
                        className={cn(CONTROL, "h-9 tabular-nums")}
                      />
                    </label>
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-ink-muted">Previous NCB (%)</span>
                      <CustomSelect
                        value={prevNcb}
                        onChange={setPrevNcb}
                        options={dropdowns.ncbs.map((n) => {
                          const clean = n.replace(/%/g, "").trim();
                          return { value: clean, label: n.includes("%") ? n : `${clean}%` };
                        })}
                      />
                    </div>
                    <label className="flex flex-col gap-1">
                      <span className="font-medium text-ink-muted">Previous Claim Amount (₹)</span>
                      <input
                        type="number"
                        value={prevClaim}
                        onChange={(e) => setPrevClaim(e.target.value)}
                        className={cn(CONTROL, "h-9 tabular-nums")}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-medium text-ink-muted">Alternate Mobile</span>
                      <input
                        type="text"
                        value={altMobile}
                        onChange={(e) => setAltMobile(e.target.value)}
                        className={cn(CONTROL, "h-9 tabular-nums")}
                      />
                    </label>
                    <label className="flex flex-col gap-1 col-span-2">
                      <span className="font-medium text-ink-muted">Payment Link</span>
                      <input
                        type="url"
                        value={paymentLink}
                        onChange={(e) => setPaymentLink(e.target.value)}
                        placeholder="https://…"
                        className={cn(CONTROL, "h-9")}
                      />
                    </label>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setRemarkRow(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  Save follow-up
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
