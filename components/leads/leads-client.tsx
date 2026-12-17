"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calculator, Flame, MessageSquareText, Scale, Search, X } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { DatePicker } from "@/components/ui/date-picker";
import { CONTROL } from "@/components/ui/field";
import { InsurerLogo } from "@/components/ui/insurer-logo";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import { updateLeadRemark } from "@/lib/actions/rate-matrices";
import { cn } from "@/lib/cn";
import { todayIST } from "@/lib/dates";
import type { MasterCompanyRow, MasterDropdownBundle } from "@/lib/data/masters";
import type { ExtendedMasterDataRow, RemarkHistoryEntry } from "@/lib/data/rate-matrices";

function formatRemarkTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(d);
}

function getRemarkHistory(r: ExtendedMasterDataRow | null): RemarkHistoryEntry[] {
  if (!r) return [];
  const raw = r.extra_data && typeof r.extra_data === "object" ? (r.extra_data as Record<string, unknown>).remark_history : null;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.filter((item): item is RemarkHistoryEntry => Boolean(item && typeof item === "object" && "text" in item));
  }
  if (r.remark && r.remark.trim()) {
    return [{ text: r.remark.trim(), created_at: r.updated_at || r.created_at }];
  }
  return [];
}

function getNextFollowupAt(r: ExtendedMasterDataRow): string | null {
  const raw = r.extra_data && typeof r.extra_data === "object" ? (r.extra_data as Record<string, unknown>).next_followup_at : null;
  return typeof raw === "string" && raw.trim() ? raw : null;
}

function getNextFollowupDateStr(r: ExtendedMasterDataRow): string | null {
  const at = getNextFollowupAt(r);
  return at && at.length >= 10 ? at.slice(0, 10) : null;
}

function getStaleRemarkDays(r: ExtendedMasterDataRow, todayStr?: string): number {
  if ((r.renewal_status ?? "New").trim().toLowerCase() === "lost") return 0;
  const fDate = getNextFollowupDateStr(r);
  if (todayStr && fDate && fDate > todayStr) return 0;
  const history = getRemarkHistory(r);
  if (history.length === 0) return 0;
  const latest = history[history.length - 1];
  const ts = new Date(latest.created_at).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
}

const ALLOWED_LEAD_STATUSES = ["new", "interested", "re follow up", "lost"];
import { formatDate, formatINR } from "@/lib/format";
import {
  calculateIrdaTariffRate,
  calculateMotorQuote,
  inferCityZone,
  matchAddonRate,
  matchDiscountRange,
  matchMasterIdv,
  type AddonRateRule,
  type DiscountRule,
} from "@/lib/quote-calculator";

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "hot", label: "Hot" },
  { value: "interested", label: "Interested" },
  { value: "lost", label: "Lost" },
];

const QUICK_TABS = [
  { key: "today", label: "Today Due" },
  { key: "today_followups", label: "Today Follow-ups" },
  { key: "stale4d", label: "Follow-up >4d" },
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
  const [scheduleFollowup, setScheduleFollowup] = useState(false);
  const [followupDate, setFollowupDate] = useState("");
  const [followupTime, setFollowupTime] = useState("11:00");
  const [busy, setBusy] = useState(false);

  // Multi-insurer comparison modal state
  const [compareRow, setCompareRow] = useState<ExtendedMasterDataRow | null>(null);
  const [cmpPlan, setCmpPlan] = useState("ZCE");
  const [cmpNcb, setCmpNcb] = useState("20");

  const today = todayIST();

  const stale4dCount = useMemo(() => rows.filter((r) => getStaleRemarkDays(r, today) > 4).length, [rows, today]);
  const todayFollowupCount = useMemo(
    () =>
      rows.filter(
        (r) =>
          (r.renewal_status ?? "New").trim().toLowerCase() !== "lost" &&
          getNextFollowupDateStr(r) === today,
      ).length,
    [rows, today],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      const fDate = getNextFollowupDateStr(r);
      const isLost = (r.renewal_status ?? "New").trim().toLowerCase() === "lost";
      if (tab === "today" && r.insurance_due_date !== today) return false;
      if (tab === "today_followups" && (isLost || fDate !== today)) return false;
      if (tab === "stale4d" && getStaleRemarkDays(r, today) <= 4) return false;
      if (tab === "hot" && !r.is_hot && (r.renewal_status ?? "").toLowerCase() !== "hot") return false;
      if (tab === "re follow up") {
        if ((r.renewal_status ?? "New").toLowerCase() !== "re follow up") return false;
        // Hide upcoming future scheduled follow-ups today; they appear on their scheduled day
        if (fDate && fDate > today) return false;
      } else if (
        tab !== "all" &&
        tab !== "today" &&
        tab !== "today_followups" &&
        tab !== "hot" &&
        tab !== "stale4d"
      ) {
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
    const matchedIdv = matchMasterIdv(dropdowns.idvs ?? [], {
      make: compareRow.manufacturer_name,
      model: compareRow.model,
      variant: compareRow.variant,
    });
    const idv = Number(compareRow.idv ?? matchedIdv?.first_year_idv ?? 0);
    const cityObj = (dropdowns.cities ?? []).find(
      (c) => c.name.toUpperCase() === (compareRow.city ?? "").trim().toUpperCase(),
    );
    const zone = inferCityZone(compareRow.city, cityObj?.zone);
    const age = Number(compareRow.vehicle_age ?? 1);
    const cc = Number(compareRow.cubic_capacity ?? matchedIdv?.cubic_capacity ?? 1197);
    const tariff =
      Number(compareRow.tariff_rate ?? 0) > 0
        ? Number(compareRow.tariff_rate)
        : calculateIrdaTariffRate({ zone, cubicCapacity: cc, vehicleAge: age });
    const ncbNum = Number(cmpNcb) || 0;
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
    setRemarkRow(r);
    setStatusVal(r.renewal_status || "New");
    setRemarkVal("");
    setIsHot(Boolean(r.is_hot));
    setPrevClaim(r.previous_claim_amount !== null ? String(r.previous_claim_amount) : "0");
    setPrevNcb(r.previous_ncb !== null ? String(r.previous_ncb) : "0");
    setPrevPremium(r.previous_year_premium !== null ? String(r.previous_year_premium) : "");
    setAltMobile(r.alternate_mobile ?? "");
    setPaymentLink(r.payment_link ?? "");
    const existingFollowup = getNextFollowupAt(r);
    if (existingFollowup && (r.renewal_status || "New").trim().toLowerCase() !== "lost") {
      setScheduleFollowup(true);
      setFollowupDate(existingFollowup.slice(0, 10));
      setFollowupTime(existingFollowup.length >= 16 ? existingFollowup.slice(11, 16) : "11:00");
    } else {
      setScheduleFollowup(false);
      setFollowupDate("");
      setFollowupTime("11:00");
    }
  }

  async function handleSaveRemark(e: React.FormEvent) {
    e.preventDefault();
    if (!remarkRow) return;

    const trimmedRemark = remarkVal.trim();
    if (trimmedRemark) {
      const normalized = trimmedRemark.toLowerCase().replace(/\s+/g, " ");
      const isDuplicate = getRemarkHistory(remarkRow).some(
        (h) => h.text.trim().toLowerCase().replace(/\s+/g, " ") === normalized,
      );
      if (isDuplicate) {
        toast("This exact remark was already saved for this lead. Please enter a new update.", "error");
        return;
      }
    }

    const isLost = statusVal.trim().toLowerCase() === "lost";
    if (!isLost && scheduleFollowup && !followupDate) {
      toast("Please select a next follow-up date.", "error");
      return;
    }

    const nextFollowupAt =
      !isLost && scheduleFollowup && followupDate ? `${followupDate}T${followupTime || "11:00"}:00+05:30` : null;

    setBusy(true);
    const res = await updateLeadRemark({
      id: remarkRow.id,
      renewal_status: statusVal,
      remark: remarkVal,
      is_hot: isHot,
      next_followup_at: nextFollowupAt,
      previous_claim_amount: prevClaim !== "" ? Number(prevClaim) : 0,
      previous_ncb: prevNcb !== "" ? Number(prevNcb) : 0,
      previous_year_premium: prevPremium !== "" ? Number(prevPremium) : null,
      alternate_mobile: altMobile,
      payment_link: paymentLink,
    });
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
              remark: res.latest_remark ?? item.remark,
              is_hot: isHot,
              ...(res.extra_data ? { extra_data: res.extra_data } : {}),
            }
          : item,
      ),
    );
    toast(res.message ?? "Updated.");
    setRemarkRow(null);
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

        {/* Status Filter Dropdown (1st position) + Quick Tabs */}
        <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-divider pb-3">
          <div className="w-40">
            <CustomSelect
              value={STATUS_FILTER_OPTIONS.some((o) => o.value === tab) ? tab : ""}
              onChange={(val) => setTab(val || "all")}
              placeholder="All"
              options={STATUS_FILTER_OPTIONS}
              className={cn(
                "h-8 text-xs font-medium",
                STATUS_FILTER_OPTIONS.some((o) => o.value === tab) && "border-accent-strong bg-accent/25 font-semibold",
              )}
            />
          </div>
          {QUICK_TABS.map((t) => (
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
              {t.key === "today_followups" && todayFollowupCount > 0 && (
                <span className="ml-1.5 rounded-full bg-surface-strong px-1.5 py-0.5 text-[10px] font-bold text-ink">
                  {todayFollowupCount}
                </span>
              )}
              {t.key === "stale4d" && stale4dCount > 0 && (
                <span className="ml-1.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  {stale4dCount}
                </span>
              )}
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
                <th className="py-2.5 pr-4 font-medium">Mobile No.</th>
                <th className="py-2.5 pr-4 font-medium">Vehicle</th>
                <th className="py-2.5 pr-4 font-medium">Allocated</th>
                <th className="py-2.5 pr-4 font-medium">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-ink-muted">
                    No leads match this filter.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => {
                  const staleDays = getStaleRemarkDays(r, today);
                  const isStale = staleDays > 4;
                  const nextFollowup = getNextFollowupAt(r);
                  return (
                  <tr
                    key={r.id}
                    className={cn(
                      "transition-colors whitespace-nowrap",
                      isStale ? "bg-amber-50/70 hover:bg-amber-100/70" : "hover:bg-surface-muted/40",
                    )}
                  >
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
                    <td className="py-2.5 pr-4 tabular-nums text-ink">{r.contact_number || "—"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">
                      {[r.manufacturer_name, r.model].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted">{r.allocated_to_user || "Unassigned"}</td>
                    <td className="py-2.5 pr-4 text-ink-muted max-w-[220px]">
                      <div className="flex flex-col gap-0.5">
                        <span className="truncate text-ink">{r.remark || "—"}</span>
                        {(isStale || nextFollowup) && (
                          <div className="flex items-center gap-1.5 text-[10px]">
                            {isStale && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-800">
                                Follow-up &gt;4d ({staleDays}d ago)
                              </span>
                            )}
                            {nextFollowup && (
                              <span className="rounded bg-surface-muted px-1.5 py-0.5 text-ink-muted">
                                Next: {formatRemarkTimestamp(nextFollowup)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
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
                    onChange={(v) => {
                      setStatusVal(v);
                      if (v.trim().toLowerCase() === "lost") {
                        setScheduleFollowup(false);
                      }
                    }}
                    options={dropdowns.statuses
                      .filter((s) => ALLOWED_LEAD_STATUSES.includes(s.trim().toLowerCase()))
                      .map((s) => ({ value: s, label: s }))}
                  />
                </div>
                <label className="flex items-center gap-2 pt-5">
                  <input type="checkbox" checked={isHot} onChange={(e) => setIsHot(e.target.checked)} />
                  <span className="font-semibold text-ink">Mark as HOT lead</span>
                </label>
                {(() => {
                  const history = getRemarkHistory(remarkRow);
                  if (history.length === 0) return null;
                  return (
                    <div className="col-span-2 flex flex-col gap-1">
                      <span className="font-medium text-ink-muted">Saved Remarks (Frozen)</span>
                      <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-control border border-divider bg-surface-muted/40 p-2.5">
                        {[...history].reverse().map((entry, idx) => (
                          <div
                            key={`${entry.created_at}-${idx}`}
                            className="rounded-control border border-divider/60 bg-surface px-2.5 py-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-ink-muted">
                              <span className="font-medium tabular-nums">{formatRemarkTimestamp(entry.created_at)}</span>
                              <div className="flex items-center gap-1.5">
                                {entry.status && <span className="rounded bg-surface-muted px-1.5 py-0.5">{entry.status}</span>}
                                {entry.staff_name && <span>by {entry.staff_name}</span>}
                              </div>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{entry.text}</p>
                            {entry.next_followup_at && (
                              <p className="mt-0.5 text-[10px] font-medium text-ink-muted">
                                Next follow-up: {formatRemarkTimestamp(entry.next_followup_at)}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">New Call Remark</span>
                  <textarea
                    rows={2}
                    value={remarkVal}
                    onChange={(e) => setRemarkVal(e.target.value)}
                    placeholder="Add next remark (previous remarks stay frozen with timestamp)…"
                    className={cn(CONTROL, "py-2")}
                  />
                </label>
                {statusVal.trim().toLowerCase() !== "lost" && (
                  <div className="col-span-2 space-y-2 rounded-control border border-divider/70 bg-surface-muted/30 p-2.5">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={scheduleFollowup}
                        onChange={(e) => setScheduleFollowup(e.target.checked)}
                      />
                      <span className="font-semibold text-ink">Schedule next follow-up (Date &amp; Time)</span>
                    </label>
                    {scheduleFollowup && (
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="flex flex-col gap-1">
                          <span className="font-medium text-ink-muted">Next Follow-up Date *</span>
                          <DatePicker value={followupDate} onChange={setFollowupDate} placeholder="Select date" />
                        </div>
                        <label className="flex flex-col gap-1">
                          <span className="font-medium text-ink-muted">Next Follow-up Time</span>
                          <input
                            type="time"
                            value={followupTime}
                            onChange={(e) => setFollowupTime(e.target.value)}
                            className={cn(CONTROL, "h-9 tabular-nums")}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
                {(remarkRow.insurance_type ?? "").trim().toLowerCase() === "renewal" && (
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
