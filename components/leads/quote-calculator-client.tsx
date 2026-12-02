"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, FileDown, MessageCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { CONTROL } from "@/components/ui/field";
import { InsurerLogo } from "@/components/ui/insurer-logo";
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
  calculateMotorQuote,
  matchAddonRate,
  matchDiscountRange,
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

  // Customer & Vehicle editable snapshot (especially useful for Standalone / Quote Request)
  const [customerName, setCustomerName] = useState(
    ex?.customer_name ?? ld?.owner_name ?? pf?.customerName ?? "",
  );
  const [customerMobile, setCustomerMobile] = useState(
    ex?.customer_mobile ?? ld?.contact_number ?? pf?.customerMobile ?? "",
  );
  const [customerAddress, setCustomerAddress] = useState(
    ex?.customer_address ?? ld?.permanent_address ?? pf?.customerAddress ?? "",
  );
  const [registrationNo, setRegistrationNo] = useState(
    ex?.registration_no ?? ld?.registration_no ?? pf?.registrationNo ?? "",
  );
  const [manufacturerName, setManufacturerName] = useState(
    ex?.manufacturer_name ?? ld?.manufacturer_name ?? pf?.manufacturerName ?? "",
  );
  const [modelName, setModelName] = useState(ex?.model ?? ld?.model ?? pf?.model ?? "");
  const [variantName, setVariantName] = useState(ex?.variant ?? ld?.variant ?? pf?.variant ?? "");
  const [fuelType, setFuelType] = useState(
    ex?.fuel_type ?? ld?.fuel_type ?? pf?.fuelType ?? dropdowns.fuelTypes[0] ?? "PETROL",
  );
  const [dueDate, setDueDate] = useState(
    ex?.due_date ?? ld?.insurance_due_date ?? pf?.dueDate ?? "",
  );

  // Quotation state
  const [quotationId, setQuotationId] = useState<string | null>(ex?.id ?? null);
  const [quoteNumber, setQuoteNumber] = useState<string>(ex?.quote_number ?? "DRAFT");
  const [version, setVersion] = useState<number>(ex?.version ?? 1);

  const [companyName, setCompanyName] = useState(defaultCompany);
  const [policyType, setPolicyType] = useState(ex?.policy_type ?? ld?.policy_type ?? "SAOD");
  const [addonPlan, setAddonPlan] = useState(
    ex?.addon_plan ?? ld?.addon_plan ?? dropdowns.addonPlans[0] ?? "ZCE",
  );
  const [idv, setIdv] = useState(String(ex?.idv ?? ld?.idv ?? pf?.idv ?? 450000));
  const [cngIdv, setCngIdv] = useState(String(ex?.cng_idv ?? ld?.cng_idv ?? 0));
  const [tariffRate, setTariffRate] = useState(String(ex?.tariff_rate ?? ld?.tariff_rate ?? 3.191));
  const [ncb, setNcb] = useState(String(ex?.ncb_percent ?? ld?.ncb ?? 20));
  const [gstPercent, setGstPercent] = useState(String(ex?.gst_percent ?? ld?.gst_percent ?? 18));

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
        vehicleAge: Number(ld?.vehicle_age ?? 1),
      }),
    [discountRules, companyName, manufacturerName, modelName, fuelType, ld, ncb],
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
        vehicleAge: Number(ld?.vehicle_age ?? 1),
      }),
    [addonRates, companyName, addonPlan, manufacturerName, modelName, fuelType, ld, ncb],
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

  // Editable TP, PA & Accessories state
  const [thirdPartyPremium, setThirdPartyPremium] = useState(String(ld?.third_party_premium ?? 0));
  const [cngKitTp, setCngKitTp] = useState(String(ld?.cng_kit_tp ?? 0));
  const [paToOwner, setPaToOwner] = useState(
    String(ld?.pa_to_owner ?? selectedCompany?.pa_to_owner ?? 320),
  );
  const [addPaToOwner, setAddPaToOwner] = useState(Boolean(ld?.add_pa_to_owner ?? false));
  const [paToDriver, setPaToDriver] = useState(String(ld?.pa_to_driver ?? 0));
  const [paToUnnamedPassenger, setPaToUnnamedPassenger] = useState(
    String(ld?.pa_to_unnamed_passenger_driver ?? 0),
  );
  const [electricalAcc, setElectricalAcc] = useState(String(ld?.electrical_acc ?? 0));
  const [nonElectricalAcc, setNonElectricalAcc] = useState(String(ld?.non_electrical_acc ?? 0));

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

  const mfgOptions = useMemo(() => {
    const set = new Set(dropdowns.manufacturers);
    if (manufacturerName && !set.has(manufacturerName)) set.add(manufacturerName);
    return [{ value: "", label: "Select manufacturer" }, ...Array.from(set).sort().map((m) => ({ value: m, label: m }))];
  }, [dropdowns.manufacturers, manufacturerName]);

  const modelOptions = useMemo(() => {
    const mfgLow = manufacturerName.trim().toLowerCase();
    const list = modelVariants.filter((m) => !mfgLow || m.make.toLowerCase() === mfgLow);
    const set = new Set(list.map((m) => m.model));
    if (modelName && !set.has(modelName)) set.add(modelName);
    return [{ value: "", label: "Select model" }, ...Array.from(set).sort().map((m) => ({ value: m, label: m }))];
  }, [modelVariants, manufacturerName, modelName]);

  const variantOptions = useMemo(() => {
    const mfgLow = manufacturerName.trim().toLowerCase();
    const modLow = modelName.trim().toLowerCase();
    const list = modelVariants.filter(
      (m) => (!mfgLow || m.make.toLowerCase() === mfgLow) && (!modLow || m.model.toLowerCase() === modLow) && m.variant,
    );
    const set = new Set(list.map((m) => m.variant));
    if (variantName && !set.has(variantName)) set.add(variantName);
    return [{ value: "", label: "Standard / Unspecified" }, ...Array.from(set).sort().map((v) => ({ value: v, label: v }))];
  }, [modelVariants, manufacturerName, modelName, variantName]);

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

    if (res.quotationId) setQuotationId(res.quotationId);
    if (res.quoteNumber) setQuoteNumber(res.quoteNumber);
    if (res.version) setVersion(res.version);
    toast(res.message ?? "Quotation saved and synced live.");
  }

  function handleDownloadPdf() {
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

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">AddOn Plan</span>
                <input
                  type="text"
                  value={addonPlan}
                  onChange={(e) => {
                    setAddonPlan(e.target.value);
                    setAddonRateOverride(null);
                  }}
                  className={cn(CONTROL, "h-9")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">IDV (₹)</span>
                <input
                  type="number"
                  value={idv}
                  onChange={(e) => setIdv(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums font-semibold")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">
                  Discount %{" "}
                  <span className="text-ink-faint">
                    ({discountRange.minDiscount}–{discountRange.maxDiscount})
                  </span>
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums font-semibold")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Tariff Rate (%)</span>
                <input
                  type="number"
                  step="0.001"
                  value={tariffRate}
                  onChange={(e) => setTariffRate(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">NCB (%)</span>
                <input
                  type="number"
                  value={ncb}
                  onChange={(e) => setNcb(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">AddOn Rate (%)</span>
                <input
                  type="number"
                  step="0.01"
                  value={addonRateOverride !== null ? addonRateOverride : String(effectiveAddonRate)}
                  onChange={(e) => setAddonRateOverride(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">GST (%)</span>
                <input
                  type="number"
                  value={gstPercent}
                  onChange={(e) => setGstPercent(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>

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

          {/* Customer & Vehicle Snapshot Controls */}
          <div className="space-y-2.5 border-t border-divider pt-3">
            <p className="font-semibold text-ink-muted">Customer &amp; Vehicle</p>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Customer Name</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={cn(CONTROL, "h-9")}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Mobile</span>
                <input
                  type="text"
                  value={customerMobile}
                  onChange={(e) => setCustomerMobile(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Reg. No</span>
                <input
                  type="text"
                  value={registrationNo}
                  onChange={(e) => setRegistrationNo(e.target.value.toUpperCase())}
                  className={cn(CONTROL, "h-9 font-mono uppercase")}
                />
              </label>
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Fuel Type</span>
                <CustomSelect
                  value={fuelType}
                  onChange={setFuelType}
                  options={dropdowns.fuelTypes.map((f) => ({ value: f, label: f }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Manufacturer</span>
                <CustomSelect
                  value={manufacturerName}
                  onChange={(v) => {
                    setManufacturerName(v);
                    setModelName("");
                    setVariantName("");
                  }}
                  searchable
                  options={mfgOptions}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Model</span>
                <CustomSelect
                  value={modelName}
                  onChange={(v) => {
                    setModelName(v);
                    setVariantName("");
                  }}
                  searchable
                  options={modelOptions}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Variant</span>
                <CustomSelect
                  value={variantName}
                  onChange={setVariantName}
                  searchable
                  options={variantOptions}
                />
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Due Date</span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={cn(CONTROL, "h-9")}
                />
              </label>
            </div>
          </div>

          {/* TP, PA & Accessories Section */}
          <div className="space-y-2.5 border-t border-divider pt-3">
            <p className="font-semibold text-ink-muted">TP, PA &amp; Accessories</p>
            <div className="grid grid-cols-2 gap-2.5">
              {!isSaod && (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">Third Party (₹)</span>
                    <input
                      type="number"
                      value={thirdPartyPremium}
                      onChange={(e) => setThirdPartyPremium(e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">CNG Kit TP (₹)</span>
                    <input
                      type="number"
                      value={cngKitTp}
                      onChange={(e) => setCngKitTp(e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">PA to Owner (₹)</span>
                    <input
                      type="number"
                      value={paToOwner}
                      onChange={(e) => setPaToOwner(e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex items-center gap-2 pt-4">
                    <input
                      type="checkbox"
                      checked={addPaToOwner}
                      onChange={(e) => setAddPaToOwner(e.target.checked)}
                    />
                    <span className="font-medium text-ink">Include PA Owner</span>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">PA to Driver (₹)</span>
                    <input
                      type="number"
                      value={paToDriver}
                      onChange={(e) => setPaToDriver(e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-ink-muted">PA Passenger (₹)</span>
                    <input
                      type="number"
                      value={paToUnnamedPassenger}
                      onChange={(e) => setPaToUnnamedPassenger(e.target.value)}
                      className={cn(CONTROL, "h-9 tabular-nums")}
                    />
                  </label>
                </>
              )}
              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Electrical Acc (₹)</span>
                <input
                  type="number"
                  value={electricalAcc}
                  onChange={(e) => setElectricalAcc(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-ink-muted">Non-Elec Acc (₹)</span>
                <input
                  type="number"
                  value={nonElectricalAcc}
                  onChange={(e) => setNonElectricalAcc(e.target.value)}
                  className={cn(CONTROL, "h-9 tabular-nums")}
                />
              </label>
            </div>
          </div>
        </Card>

        {/* Right Executive Quotation Template Preview */}
        <div className="overflow-hidden rounded-card border border-divider bg-white shadow-card text-xs text-ink">
          {/* Branded Top Banner */}
          <div
            className="flex flex-wrap items-center justify-between gap-4 px-6 py-5"
            style={{ backgroundColor: headerBg, color: headerFg }}
          >
            <div className="flex items-center gap-3.5">
              <div className="rounded-tile bg-white p-1.5 shadow-xs">
                <InsurerLogo name={companyName} logoUrl={selectedCompany?.logo_url} size="md" />
              </div>
              <div>
                <p className="text-base font-bold">{companyName}</p>
                <p className="text-[11px] opacity-85">
                  SecureDrive Insurance Advisory · Preferred Channel Partner
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-mono text-xs font-bold">
                {quoteNumber} · v{version}
              </p>
              <p className="text-[11px] opacity-85 tabular-nums">
                {formatDate(new Date().toISOString().slice(0, 10))}
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {/* Title Strip */}
            <div className="rounded-tile border border-divider bg-surface-muted/40 px-4 py-2.5 text-center font-bold tracking-wide text-ink">
              {policyType.toUpperCase()} MOTOR INSURANCE RENEWAL QUOTATION
            </div>

            {/* 4-Card Executive KPI Summary Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-tile border border-divider bg-surface p-3">
                <span className="block text-[11px] text-ink-muted">Insured Declared Value</span>
                <span className="mt-1 block text-base font-bold tabular-nums text-ink">
                  {formatINR(breakdown.idv)}
                </span>
              </div>
              <div className="rounded-tile border border-divider bg-surface p-3">
                <span className="block text-[11px] text-ink-muted">Offered Discount</span>
                <span className="mt-1 block text-base font-bold tabular-nums text-positive">
                  {breakdown.discountPercent}%
                </span>
              </div>
              <div className="rounded-tile border border-divider bg-surface p-3">
                <span className="block text-[11px] text-ink-muted">No Claim Bonus</span>
                <span className="mt-1 block text-base font-bold tabular-nums text-ink">
                  {breakdown.ncbPercent}%
                </span>
              </div>
              <div className="rounded-tile border border-accent-strong bg-accent-soft/70 p-3">
                <span className="block text-[11px] font-medium text-ink">Final Payable</span>
                <span className="mt-1 block text-base font-bold tabular-nums text-ink">
                  {formatINR(breakdown.finalPayablePremium)}
                </span>
              </div>
            </div>

            {/* Insured & Vehicle Details */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-tile border border-divider p-4 space-y-1.5">
                <p className="font-semibold text-ink-muted">Insured Details</p>
                <p className="text-sm font-bold text-ink">{customerName || "Valued Customer"}</p>
                <p className="text-ink-muted leading-relaxed">{customerAddress || "Address on file"}</p>
                <p className="tabular-nums font-medium text-ink">Contact: {customerMobile || "—"}</p>
              </div>
              <div className="rounded-tile border border-divider p-4 space-y-1.5">
                <p className="font-semibold text-ink-muted">Vehicle Details</p>
                <p className="font-mono text-sm font-bold text-ink">{registrationNo || "—"}</p>
                <p className="font-medium text-ink">
                  {[manufacturerName, modelName, variantName].filter(Boolean).join(" · ") || "—"}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-ink-muted">
                  <span>
                    Fuel: <strong className="text-ink">{fuelType || "—"}</strong>
                  </span>
                  <span>
                    Due:{" "}
                    <strong className="text-ink tabular-nums">
                      {dueDate ? formatDate(dueDate) : "—"}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Schedule of Premium */}
            <div className="overflow-hidden rounded-tile border border-divider">
              <div
                className="px-4 py-2 text-xs font-bold"
                style={{ backgroundColor: headerBg, color: headerFg }}
              >
                Schedule of Premium
              </div>
              <table className="w-full border-collapse text-xs">
                <tbody className="divide-y divide-divider">
                  <tr>
                    <td className="px-4 py-2 font-medium text-ink-muted">Insured Declared Value (IDV)</td>
                    <td className="px-4 py-2 text-right font-bold tabular-nums">{formatINR(breakdown.idv)}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-ink-muted">Basic OD Premium ({breakdown.tariffRate}%)</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatINR(breakdown.basicOdPremium)}</td>
                  </tr>
                  {breakdown.cngKitOd > 0 && (
                    <tr>
                      <td className="px-4 py-2 text-ink-muted">
                        CNG Kit OD (IDV {formatINR(breakdown.cngIdv)})
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatINR(breakdown.cngKitOd)}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="px-4 py-2 text-ink-muted">
                      Less: Offered Discount ({breakdown.discountPercent}%)
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-positive">
                      -{formatINR(breakdown.discountAmount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-ink-muted">
                      Less: No Claim Bonus ({breakdown.ncbPercent}%)
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-positive">
                      -{formatINR(breakdown.ncbAmount)}
                    </td>
                  </tr>
                  <tr className="bg-surface-muted/40">
                    <td className="px-4 py-2 font-semibold text-ink">Net Own Damage (OD) Premium</td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums">
                      {formatINR(breakdown.finalOdPremium)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-ink-muted">
                      AddOn Cover ({addonPlan || "Standard"} @ {breakdown.addonRatePercent}%)
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatINR(breakdown.addonPremium)}</td>
                  </tr>
                  {breakdown.fixedBenefit > 0 && (
                    <tr>
                      <td className="px-4 py-2 text-ink-muted">Plan Fixed Benefits ({policyType})</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatINR(breakdown.fixedBenefit)}</td>
                    </tr>
                  )}
                  {breakdown.tpAndAccessoriesTotal > 0 && (
                    <tr>
                      <td className="px-4 py-2 text-ink-muted">Third Party, PA &amp; Accessories</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {formatINR(breakdown.tpAndAccessoriesTotal)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="px-4 py-2 text-ink-muted">Taxable Subtotal</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {formatINR(breakdown.subtotalBeforeGst)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-ink-muted">GST ({breakdown.gstPercent}%)</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatINR(breakdown.gstAmount)}</td>
                  </tr>
                  <tr className="bg-accent-soft/70">
                    <td className="px-4 py-3 text-sm font-bold text-ink">Final Payable Premium</td>
                    <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-ink">
                      {formatINR(breakdown.finalPayablePremium)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Cheque / Payment Box */}
            <div className="rounded-tile border border-divider bg-surface-muted/40 px-4 py-2.5 text-center font-semibold text-ink">
              Kindly draw the cheque / payment in favour of{" "}
              <span className="underline">{companyName}</span> for{" "}
              <span className="tabular-nums font-bold">{formatINR(breakdown.finalPayablePremium)}</span>
            </div>

            {/* Policy Coverages */}
            {coverages.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-ink border-b border-divider pb-1">
                  Included Policy Coverages
                </p>
                <ul className="grid gap-1.5 sm:grid-cols-2 text-[11px] text-ink-muted">
                  {coverages.map((cov) => (
                    <li key={cov} className="flex items-start gap-1.5">
                      <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-positive" />
                      <span>{cov}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
