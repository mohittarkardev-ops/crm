"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileDown, MessageCircle, Save } from "lucide-react";
import { QuotationSheet } from "@/components/quotes/quotation-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { CONTROL } from "@/components/ui/field";
import { toast } from "@/components/ui/toaster";
import { saveUnifiedQuotation } from "@/lib/actions/quotations";
import { cn } from "@/lib/cn";
import type {
  MasterCompanyRow,
  MasterDropdownBundle,
  MasterModelVariantRow,
} from "@/lib/data/masters";
import type { QuotationRow } from "@/lib/data/quotations";
import type { ExtendedMasterDataRow } from "@/lib/data/rate-matrices";
import { formatDate, formatINR } from "@/lib/format";
import { generateQuotationPdf } from "@/lib/pdf/quotation-pdf";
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

export type QuoteGeneratorSource = {
  mode: "lead" | "quote_request" | "standalone";
  backHref: string;
  backLabel: string;
  leadId?: string | null;
  quoteRequestId?: string | null;
  userId?: string | null;
  policyId?: string | null;
  existingQuotation?: QuotationRow | null;
  lead?: ExtendedMasterDataRow | null;
  prefill?: {
    customerName?: string | null;
    customerMobile?: string | null;
    customerAddress?: string | null;
    registrationNo?: string | null;
    manufacturerName?: string | null;
    model?: string | null;
    variant?: string | null;
    fuelType?: string | null;
    companyName?: string | null;
    idv?: number | null;
    dueDate?: string | null;
    notes?: string | null;
  };
};

export function QuoteCalculatorClient({
  source,
  initialCompany,
  companies,
  dropdowns,
  modelVariants = [],
  coverages,
  addonRates,
  discountRules,
}: {
  source: QuoteGeneratorSource;
  initialCompany?: string;
  companies: MasterCompanyRow[];
  dropdowns: MasterDropdownBundle;
  modelVariants?: MasterModelVariantRow[];
  coverages: string[];
  addonRates: AddonRateRule[];
  discountRules: DiscountRule[];
}) {
  const activeCompanies = companies.filter((c) => c.is_active);
  const ex = source.existingQuotation;
  const ld = source.lead;
  const pf = source.prefill;

  const defaultCompany =
    initialCompany ||
    ex?.company_name ||
    ld?.quoted_company ||
    ld?.insurance_company_name ||
    pf?.companyName ||
    activeCompanies[0]?.name ||
    "";

  // Customer & Vehicle snapshot from Lead / Quote Request / Quotation
  const customerName = ex?.customer_name ?? ld?.owner_name ?? pf?.customerName ?? "";
  const customerMobile = ex?.customer_mobile ?? ld?.contact_number ?? pf?.customerMobile ?? "";
  const customerAddress = ex?.customer_address ?? ld?.permanent_address ?? pf?.customerAddress ?? "";
  const registrationNo = ex?.registration_no ?? ld?.registration_no ?? pf?.registrationNo ?? "";
  const manufacturerName = ex?.manufacturer_name ?? ld?.manufacturer_name ?? pf?.manufacturerName ?? "";
  const modelName = ex?.model ?? ld?.model ?? pf?.model ?? "";
  const variantName = ex?.variant ?? ld?.variant ?? pf?.variant ?? "";

  const matchedCatalog = useMemo(
    () =>
      modelVariants.find(
        (m) =>
          m.make.toLowerCase() === manufacturerName.trim().toLowerCase() &&
          m.model.toLowerCase() === modelName.trim().toLowerCase() &&
          (!variantName || m.variant.toLowerCase() === variantName.trim().toLowerCase()),
      ) ??
      modelVariants.find(
        (m) =>
          m.make.toLowerCase() === manufacturerName.trim().toLowerCase() &&
          m.model.toLowerCase() === modelName.trim().toLowerCase(),
      ) ??
      null,
    [modelVariants, manufacturerName, modelName, variantName],
  );

  const fuelType =
    ex?.fuel_type ?? ld?.fuel_type ?? pf?.fuelType ?? matchedCatalog?.fuel_type ?? dropdowns.fuelTypes[0] ?? "PETROL";
  const dueDate = ex?.due_date ?? ld?.insurance_due_date ?? pf?.dueDate ?? "";

  const matchedIdvEntry = useMemo(
    () =>
      matchMasterIdv(dropdowns.idvs ?? [], {
        make: manufacturerName,
        model: modelName,
        variant: variantName,
      }),
    [dropdowns.idvs, manufacturerName, modelName, variantName],
  );

  const defaultCityObj = useMemo(
    () =>
      (dropdowns.cities ?? []).find(
        (c) => c.name.toUpperCase() === (ld?.city ?? "").trim().toUpperCase(),
      ) ?? null,
    [dropdowns.cities, ld?.city],
  );

  const [tariffZone, setTariffZone] = useState<"A" | "B">(
    inferCityZone(ld?.city, defaultCityObj?.zone),
  );
  const [cubicCapacity, setCubicCapacity] = useState<string>(
    String(ld?.cubic_capacity ?? matchedIdvEntry?.cubic_capacity ?? matchedCatalog?.cubic_capacity ?? 1197),
  );
  const [vehicleAge, setVehicleAge] = useState<string>(() => {
    if (ld?.vehicle_age !== null && ld?.vehicle_age !== undefined) return String(ld.vehicle_age);
    if (ld?.date_of_registration) {
      const yr = new Date(ld.date_of_registration).getFullYear();
      if (Number.isFinite(yr) && yr > 1980) {
        return String(Math.max(0, new Date().getFullYear() - yr));
      }
    }
    return "1";
  });

  // Quotation state
  const [quotationId, setQuotationId] = useState<string | null>(ex?.id ?? null);
  const [quoteNumber, setQuoteNumber] = useState<string>(ex?.quote_number ?? "DRAFT");
  const [version, setVersion] = useState<number>(ex?.version ?? 1);

  const [companyName, setCompanyName] = useState(defaultCompany);
  const [policyType, setPolicyType] = useState(ex?.policy_type ?? ld?.policy_type ?? "SAOD");
  const [addonPlan, setAddonPlan] = useState(
    ex?.addon_plan ?? ld?.addon_plan ?? dropdowns.addonPlans[0] ?? "ZCE",
  );
  const [idv, setIdv] = useState(
    String(ex?.idv ?? ld?.idv ?? pf?.idv ?? matchedIdvEntry?.first_year_idv ?? 450000),
  );
  const [cngIdv, setCngIdv] = useState(String(ex?.cng_idv ?? ld?.cng_idv ?? 0));
  const calculatedTariffRate = calculateIrdaTariffRate({
    zone: tariffZone,
    cubicCapacity: Number(cubicCapacity) || 1197,
    vehicleAge: Number(vehicleAge) || 0,
  });
  const tariffRate = String(calculatedTariffRate);
  const [ncb, setNcb] = useState(String(ex?.ncb_percent ?? ld?.ncb ?? 20));
  const gstPercent = String(ex?.gst_percent ?? ld?.gst_percent ?? 18);

  const selectedCompany = activeCompanies.find((c) => c.name === companyName) ?? activeCompanies[0];

  const discountRange = useMemo(
    () =>
      matchDiscountRange(discountRules, {
        companyName,
        manufacturer: manufacturerName,
        model: modelName,
        fuelType,
        city: ld?.city,
        ncb: Number(ncb) || 0,
        vehicleAge: Number(vehicleAge) || Number(ld?.vehicle_age ?? 1),
      }),
    [discountRules, companyName, manufacturerName, modelName, fuelType, ld, ncb, vehicleAge],
  );

  const matchedAddonRate = useMemo(
    () =>
      matchAddonRate(addonRates, {
        companyName,
        addonPlan,
        manufacturer: manufacturerName,
        model: modelName,
        fuelType,
        city: ld?.city,
        ncb: Number(ncb) || 0,
        vehicleAge: Number(vehicleAge) || Number(ld?.vehicle_age ?? 1),
      }),
    [addonRates, companyName, addonPlan, manufacturerName, modelName, fuelType, ld, ncb, vehicleAge],
  );

  const [discount, setDiscount] = useState(
    String(ex?.discount_percent ?? ld?.offered_discount ?? ld?.discount ?? (discountRange.maxDiscount || 75)),
  );
  const [addonRateOverride, setAddonRateOverride] = useState<string | null>(
    ex ? String(ex.addon_rate_percent) : null,
  );
  const effectiveAddonRate =
    addonRateOverride !== null
      ? Number(addonRateOverride) || 0
      : matchedAddonRate || Number(ld?.addon_rate ?? 0);

  // TP, PA & Accessories snapshot from Lead / Company
  const thirdPartyPremium = String(ld?.third_party_premium ?? 0);
  const cngKitTp = String(ld?.cng_kit_tp ?? 0);
  const [paToOwner, setPaToOwner] = useState(
    String(ld?.pa_to_owner ?? selectedCompany?.pa_to_owner ?? 320),
  );
  const addPaToOwner = Boolean(ld?.add_pa_to_owner ?? false);
  const paToDriver = String(ld?.pa_to_driver ?? 0);
  const paToUnnamedPassenger = String(ld?.pa_to_unnamed_passenger_driver ?? 0);
  const electricalAcc = String(ld?.electrical_acc ?? 0);
  const nonElectricalAcc = String(ld?.non_electrical_acc ?? 0);

  const rawDiscountNum = Number(discount);
  const isDiscountOutOfRange =
    discount.trim() === "" ||
    !Number.isFinite(rawDiscountNum) ||
    rawDiscountNum < discountRange.minDiscount ||
    rawDiscountNum > discountRange.maxDiscount;

  function handleCompanyChange(newCompany: string) {
    setCompanyName(newCompany);
    setAddonRateOverride(null);
    const nextRange = matchDiscountRange(discountRules, {
      companyName: newCompany,
      manufacturer: manufacturerName,
      model: modelName,
      fuelType,
      city: ld?.city,
      ncb: Number(ncb) || 0,
      vehicleAge: Number(ld?.vehicle_age ?? 1),
    });
    setDiscount(String(nextRange.maxDiscount || 75));
    const nextCo = activeCompanies.find((c) => c.name === newCompany);
    if (nextCo?.pa_to_owner) {
      setPaToOwner(String(nextCo.pa_to_owner));
    }
  }

  const isSaod = policyType.toUpperCase() === "SAOD";
  const fixedBenefit = selectedCompany
    ? isSaod
      ? Number(selectedCompany.saod_benefits ?? 0)
      : Number(selectedCompany.package_benefits ?? 0)
    : 0;

  const breakdown = useMemo(
    () =>
      calculateMotorQuote({
        idv: Number(idv) || 0,
        cngIdv: Number(cngIdv) || 0,
        fuelType,
        tariffRate: Number(tariffRate) || 0,
        discountPercent: Number(discount) || 0,
        ncbPercent: Number(ncb) || 0,
        addonRatePercent: effectiveAddonRate,
        fixedBenefit,
        policyType,
        gstPercent: Number(gstPercent) || 18,
        electricalAcc: Number(electricalAcc) || 0,
        nonElectricalAcc: Number(nonElectricalAcc) || 0,
        thirdPartyPremium: Number(thirdPartyPremium) || 0,
        cngKitTp: Number(cngKitTp) || 0,
        paToDriver: Number(paToDriver) || 0,
        paToUnnamedPassenger: Number(paToUnnamedPassenger) || 0,
        paToOwner: Number(paToOwner) || 0,
        addPaToOwner,
      }),
    [
      idv,
      cngIdv,
      fuelType,
      tariffRate,
      discount,
      ncb,
      effectiveAddonRate,
      fixedBenefit,
      policyType,
      gstPercent,
      electricalAcc,
      nonElectricalAcc,
      thirdPartyPremium,
      cngKitTp,
      paToDriver,
      paToUnnamedPassenger,
      paToOwner,
      addPaToOwner,
    ],
  );

  const [saving, setSaving] = useState(false);

  async function handleSaveQuote() {
    if (isDiscountOutOfRange) {
      toast(
        `Discount % must be between ${discountRange.minDiscount}% and ${discountRange.maxDiscount}%.`,
        "error",
      );
      return;
    }
    if ((Number(idv) || 0) < 0 || (Number(cngIdv) || 0) < 0) {
      toast("IDV and CNG IDV cannot be negative.", "error");
      return;
    }
    setSaving(true);
    const res = await saveUnifiedQuotation({
      id: quotationId,
      quote_request_id: source.quoteRequestId ?? null,
      lead_id: source.leadId ?? null,
      user_id: source.userId ?? null,
      policy_id: source.policyId ?? null,
      customer_name: customerName,
      customer_mobile: customerMobile,
      customer_address: customerAddress,
      registration_no: registrationNo,
      manufacturer_name: manufacturerName,
      model: modelName,
      variant: variantName,
      fuel_type: fuelType,
      policy_type: policyType,
      addon_plan: addonPlan,
      due_date: dueDate || null,
      company_name: companyName,
      company_logo_url: selectedCompany?.logo_url ?? null,
      company_bg_color: selectedCompany?.bg_color ?? null,
      company_text_color: selectedCompany?.text_color ?? null,
      idv: breakdown.idv,
      cng_idv: breakdown.cngIdv,
      tariff_rate: breakdown.tariffRate,
      basic_od_premium: breakdown.basicOdPremium,
      cng_kit_od: breakdown.cngKitOd,
      discount_percent: breakdown.discountPercent,
      discount_amount: breakdown.discountAmount,
      gross_od_premium: breakdown.grossOdPremium,
      ncb_percent: breakdown.ncbPercent,
      ncb_amount: breakdown.ncbAmount,
      final_od_premium: breakdown.finalOdPremium,
      addon_rate_percent: breakdown.addonRatePercent,
      addon_premium: breakdown.addonPremium,
      fixed_benefit: breakdown.fixedBenefit,
      tp_and_accessories_total: breakdown.tpAndAccessoriesTotal,
      subtotal_before_gst: breakdown.subtotalBeforeGst,
      gst_percent: breakdown.gstPercent,
      gst_amount: breakdown.gstAmount,
      final_payable_premium: breakdown.finalPayablePremium,
      coverages,
      notes: pf?.notes ?? null,
    });
    setSaving(false);

    if (!res.ok) {
      toast(res.error ?? "Failed to save quotation.", "error");
      return;
    }

    if (res.quotationId) {
      setQuotationId(res.quotationId);
      if (typeof window !== "undefined" && window.location.pathname === "/quotes/generator") {
        window.history.replaceState(null, "", `/quotes/generator?quotationId=${res.quotationId}`);
      }
    }
    if (res.quoteNumber) setQuoteNumber(res.quoteNumber);
    if (res.version) setVersion(res.version);
    toast(res.message ?? "Quotation saved and synced live.");
  }

  function handleDownloadPdf() {
    if (isDiscountOutOfRange) {
      toast(
        `Discount % must be between ${discountRange.minDiscount}% and ${discountRange.maxDiscount}% to download PDF.`,
        "error",
      );
      return;
    }
    generateQuotationPdf({
      quoteNumber,
      version,
      dateLabel: formatDate(new Date().toISOString().slice(0, 10)),
      companyName,
      bgColor: selectedCompany?.bg_color,
      textColor: selectedCompany?.text_color,
      policyType,
      addonPlan,
      customerName,
      customerMobile,
      customerAddress,
      registrationNo,
      vehicleLabel: [manufacturerName, modelName, variantName].filter(Boolean).join(" "),
      fuelType,
      dueDateLabel: dueDate ? formatDate(dueDate) : "—",
      breakdown,
      coverages,
    });
  }

  const whatsappText = encodeURIComponent(
    `*SecureDrive Insurance Quotation (${quoteNumber})*\n` +
      `Vehicle: ${registrationNo || "Motor"} (${[manufacturerName, modelName, variantName].filter(Boolean).join(" ")})\n` +
      `Insurer: ${companyName}\n` +
      `Policy Type: ${policyType} (${addonPlan || "Standard"})\n` +
      `IDV: ${formatINR(breakdown.idv)}\n` +
      `Final Payable Premium (incl. GST): *${formatINR(breakdown.finalPayablePremium)}*\n` +
      `Cheque in favour of: ${companyName}`,
  );
  const cleanPhone = customerMobile.replace(/\D/g, "");
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone}?text=${whatsappText}`
    : `https://wa.me/?text=${whatsappText}`;

  const headerBg = selectedCompany?.bg_color || "#1c1c1c";
  const headerFg = selectedCompany?.text_color || "#ffffff";

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={source.backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft size={14} />
          {source.backLabel}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={quotationId ? "positive" : "accent"}>
            {quotationId ? `${quoteNumber} · v${version} Live` : "New Quotation Draft"}
          </Chip>

          <Button
            type="button"
            variant="primary"
            className="h-9 px-3.5 text-xs"
            loading={saving}
            onClick={() => void handleSaveQuote()}
          >
            <Save size={14} />
            {quotationId ? "Update & Sync Live" : "Save & Sync Live"}
          </Button>

          <Button
            type="button"
            variant="secondary"
            className="h-9 px-3.5 text-xs"
            disabled={isDiscountOutOfRange}
            title={
              isDiscountOutOfRange
                ? `Discount must be between ${discountRange.minDiscount}% and ${discountRange.maxDiscount}%`
                : "Download PDF"
            }
            onClick={handleDownloadPdf}
          >
            <FileDown size={14} />
            Download PDF
          </Button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-control border border-divider bg-surface-strong px-3.5 text-xs font-medium text-ink hover:bg-surface-muted"
          >
            <MessageCircle size={14} />
            WhatsApp
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[360px_1fr] items-start">
        {/* Left Live Control Panel */}
        <Card className="space-y-4 text-xs">
          <h3 className="text-sm font-semibold text-ink border-b border-divider pb-2">
            Quotation Controls
          </h3>

          <div className="space-y-2.5">
            <p className="font-semibold text-ink-muted">Insurer &amp; Plan</p>
            <div className="flex flex-col gap-1">
              <span className="font-medium text-ink-muted">Insurance Company</span>
              <CustomSelect
                value={companyName}
                onChange={handleCompanyChange}
                searchable
                options={activeCompanies.map((c) => ({ value: c.name, label: c.name }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Policy Type</span>
                <CustomSelect
                  value={policyType}
                  onChange={setPolicyType}
                  options={dropdowns.policyTypes.map((p) => ({ value: p, label: p }))}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">AddOn Plan</span>
                <CustomSelect
                  value={addonPlan}
                  onChange={(v) => {
                    setAddonPlan(v);
                    setAddonRateOverride(null);
                  }}
                  searchable
                  options={(dropdowns.addonPlans.length > 0 ? dropdowns.addonPlans : ["ZCE"]).map((p) => ({
                    value: p,
                    label: p,
                  }))}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">IDV (₹)</span>
                <input
                  type="number"
                  value={idv}
                  onChange={(e) => setIdv(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums font-semibold")}
                />
                {matchedIdvEntry && (
                  <button
                    type="button"
                    onClick={() => setIdv(String(matchedIdvEntry.first_year_idv))}
                    className="text-left text-[10px] font-medium text-ink-muted hover:text-ink underline"
                  >
                    1st Yr IDV Master: {formatINR(matchedIdvEntry.first_year_idv)} (Use)
                  </button>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">
                  Discount %{" "}
                  <span className="text-ink-faint">
                    ({discountRange.minDiscount}–{discountRange.maxDiscount})
                  </span>
                </span>
                <input
                  type="number"
                  min={discountRange.minDiscount}
                  max={discountRange.maxDiscount}
                  step="0.5"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className={cn(
                    CONTROL,
                    "h-9 tabular-nums font-semibold",
                    isDiscountOutOfRange && "border-negative focus:border-negative",
                  )}
                />
                {isDiscountOutOfRange && (
                  <span className="text-[10px] font-medium text-negative">
                    Allowed: {discountRange.minDiscount}%–{discountRange.maxDiscount}%
                  </span>
                )}
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">City Zone (Tariff)</span>
                <CustomSelect
                  value={tariffZone}
                  onChange={(v) => setTariffZone(v === "A" ? "A" : "B")}
                  options={[
                    { value: "A", label: "Zone A (Metro)" },
                    { value: "B", label: "Zone B (Rest of India)" },
                  ]}
                />
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Engine CC</span>
                <input
                  type="number"
                  min={50}
                  value={cubicCapacity}
                  onChange={(e) => setCubicCapacity(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Vehicle Age (yrs)</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={vehicleAge}
                  onChange={(e) => setVehicleAge(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Tariff Rate (%) · Auto</span>
                <input
                  type="number"
                  step="0.001"
                  value={tariffRate}
                  readOnly
                  disabled
                  className={cn(CONTROL, "h-9 tabular-nums bg-surface-muted/60 text-ink-muted cursor-not-allowed")}
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">NCB (%)</span>
                <CustomSelect
                  value={ncb}
                  onChange={setNcb}
                  options={dropdowns.ncbs.map((n) => {
                    const clean = n.replace(/%/g, "").trim();
                    return { value: clean, label: n.includes("%") ? n : `${clean}%` };
                  })}
                />
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">AddOn Rate (%)</span>
                <input
                  type="number"
                  step="0.01"
                  value={addonRateOverride !== null ? addonRateOverride : String(effectiveAddonRate)}
                  readOnly
                  disabled
                  className={cn(CONTROL, "h-9 tabular-nums bg-surface-muted/60 text-ink-muted cursor-not-allowed")}
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">GST (%)</span>
                <CustomSelect
                  value={gstPercent}
                  disabled
                  options={dropdowns.gsts.map((g) => {
                    const clean = g.replace(/%/g, "").trim();
                    return { value: clean, label: g.includes("%") ? g : `${clean}%` };
                  })}
                />
              </div>

              <label className="flex flex-col gap-1 col-span-2">
                <span className="font-medium text-ink-muted">CNG IDV (₹)</span>
                <input
                  type="number"
                  value={cngIdv}
                  onChange={(e) => setCngIdv(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>
            </div>
          </div>
        </Card>

        {/* Right Executive Quotation Template Preview */}
        <QuotationSheet
          quoteNumber={quoteNumber}
          version={version}
          dateLabel={formatDate(new Date().toISOString().slice(0, 10))}
          companyName={companyName}
          logoUrl={selectedCompany?.logo_url}
          bgColor={selectedCompany?.bg_color}
          textColor={selectedCompany?.text_color}
          policyType={policyType}
          insuranceType="Renewal"
          addonPlan={addonPlan}
          customerName={customerName}
          customerMobile={customerMobile}
          customerAddress={customerAddress}
          registrationNo={registrationNo}
          vehicleLabel={[manufacturerName, modelName, variantName].filter(Boolean).join(" ")}
          fuelType={fuelType}
          dueDateLabel={dueDate ? formatDate(dueDate) : "—"}
          breakdown={breakdown}
          coverages={coverages}
        />
      </div>
    </div>
  );
}
