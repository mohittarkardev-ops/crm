/**
 * Pure Indian Motor Insurance Premium & Multi-Insurer Comparison Engine.
 * Works identically on client (for live IDV/Discount tweaking) and server.
 */

export type AddonRateRule = {
  id: string;
  company_name: string;
  manufacturer_name: string | null;
  model: string | null;
  segment: string | null;
  fuel_type: string | null;
  vehicle_age: number;
  addon_plan: string;
  rate: number;
  ncb: number | null;
  city: string | null;
  is_active: boolean;
};

export type DiscountRule = {
  id: string;
  company_name: string;
  manufacturer_name: string | null;
  model: string | null;
  segment: string | null;
  fuel_type: string | null;
  vehicle_age: number;
  min_discount: number;
  max_discount: number;
  ncb: number | null;
  city: string | null;
  is_active: boolean;
};

export type QuoteInput = {
  idv: number;
  cngIdv?: number;
  tariffRate: number;
  discountPercent: number;
  ncbPercent: number;
  addonRatePercent: number;
  fixedBenefit: number;
  policyType: string; // "SAOD" | "Package" | "Third Party (TP)"
  gstPercent: number;
  electricalAcc?: number;
  nonElectricalAcc?: number;
  thirdPartyPremium?: number;
  cngKitTp?: number;
  paToDriver?: number;
  paToUnnamedPassenger?: number;
  paToOwner?: number;
  addPaToOwner?: boolean;
};

export type QuoteBreakdown = {
  idv: number;
  cngIdv: number;
  tariffRate: number;
  basicOdPremium: number;
  cngKitOd: number;
  discountPercent: number;
  discountAmount: number;
  grossOdPremium: number;
  ncbPercent: number;
  ncbAmount: number;
  finalOdPremium: number;
  addonRatePercent: number;
  addonPremium: number;
  fixedBenefit: number;
  tpAndAccessoriesTotal: number;
  subtotalBeforeGst: number;
  gstPercent: number;
  gstAmount: number;
  finalPayablePremium: number;
};

export function calculateMotorQuote(input: QuoteInput): QuoteBreakdown {
  const idv = Math.max(0, Number(input.idv) || 0);
  const cngIdv = Math.max(0, Number(input.cngIdv) || 0);
  const tariffRate = Math.max(0, Number(input.tariffRate) || 0);
  const discountPercent = Math.min(100, Math.max(0, Number(input.discountPercent) || 0));
  const ncbPercent = Math.min(100, Math.max(0, Number(input.ncbPercent) || 0));
  const addonRatePercent = Math.max(0, Number(input.addonRatePercent) || 0);
  const fixedBenefit = Math.max(0, Number(input.fixedBenefit) || 0);
  const gstPercent = Math.max(0, Number(input.gstPercent ?? 18));

  const isTpOnly = input.policyType.toUpperCase().includes("TP") || input.policyType.toUpperCase().includes("THIRD");
  const isSaod = input.policyType.toUpperCase() === "SAOD";

  const basicOdPremium = isTpOnly ? 0 : Math.round(idv * (tariffRate / 100));
  const cngKitOd = isTpOnly || cngIdv <= 0 ? 0 : Math.round(cngIdv * 0.04);
  const odBase = basicOdPremium + cngKitOd;

  const discountAmount = Math.round(odBase * (discountPercent / 100));
  const grossOdPremium = Math.max(0, odBase - discountAmount);

  const ncbAmount = Math.round(grossOdPremium * (ncbPercent / 100));
  const finalOdPremium = Math.max(0, grossOdPremium - ncbAmount);

  const addonPremium = isTpOnly ? 0 : Math.round(idv * (addonRatePercent / 100));

  const electricalAcc = Math.max(0, Number(input.electricalAcc) || 0);
  const nonElectricalAcc = Math.max(0, Number(input.nonElectricalAcc) || 0);
  const thirdPartyPremium = isSaod ? 0 : Math.max(0, Number(input.thirdPartyPremium) || 0);
  const cngKitTp = isSaod ? 0 : Math.max(0, Number(input.cngKitTp) || 0);
  const paToDriver = isSaod ? 0 : Math.max(0, Number(input.paToDriver) || 0);
  const paToUnnamedPassenger = isSaod ? 0 : Math.max(0, Number(input.paToUnnamedPassenger) || 0);
  const paToOwner = isSaod ? 0 : input.addPaToOwner ? Math.max(0, Number(input.paToOwner) || 0) : 0;

  const tpAndAccessoriesTotal = Math.round(
    electricalAcc + nonElectricalAcc + thirdPartyPremium + cngKitTp + paToDriver + paToUnnamedPassenger + paToOwner,
  );

  const subtotalBeforeGst = finalOdPremium + addonPremium + fixedBenefit + tpAndAccessoriesTotal;
  const gstAmount = Math.round(subtotalBeforeGst * (gstPercent / 100));
  const finalPayablePremium = Math.round(subtotalBeforeGst + gstAmount);

  return {
    idv,
    cngIdv,
    tariffRate,
    basicOdPremium,
    cngKitOd,
    discountPercent,
    discountAmount,
    grossOdPremium,
    ncbPercent,
    ncbAmount,
    finalOdPremium,
    addonRatePercent,
    addonPremium,
    fixedBenefit,
    tpAndAccessoriesTotal,
    subtotalBeforeGst,
    gstPercent,
    gstAmount,
    finalPayablePremium,
  };
}

function norm(s: string | null | undefined): string {
  return (s ?? "").trim().toLowerCase();
}

function specificityScore(
  rule: {
    manufacturer_name: string | null;
    model: string | null;
    fuel_type: string | null;
    city: string | null;
    ncb: number | null;
    vehicle_age: number;
  },
  criteria: {
    manufacturer?: string | null;
    model?: string | null;
    fuelType?: string | null;
    city?: string | null;
    ncb?: number | null;
    vehicleAge: number;
  },
): number {
  let score = 0;

  if (rule.manufacturer_name) {
    if (norm(rule.manufacturer_name) !== norm(criteria.manufacturer)) return -1;
    score += 10;
  }
  if (rule.model) {
    if (norm(rule.model) !== norm(criteria.model)) return -1;
    score += 20;
  }
  if (rule.fuel_type) {
    if (norm(rule.fuel_type) !== norm(criteria.fuelType)) return -1;
    score += 5;
  }
  if (rule.city) {
    if (norm(rule.city) !== norm(criteria.city)) return -1;
    score += 8;
  }
  if (rule.ncb !== null && rule.ncb !== undefined) {
    if (Number(rule.ncb) !== Number(criteria.ncb ?? 0)) return -1;
    score += 4;
  }
  if (Number(rule.vehicle_age) === Number(criteria.vehicleAge)) {
    score += 15;
  } else if (Number(rule.vehicle_age) > Number(criteria.vehicleAge)) {
    return -1;
  } else {
    // Fallback to nearest lower age rule if exact age isn't defined
    score += Math.max(0, 5 - Math.abs(Number(criteria.vehicleAge) - Number(rule.vehicle_age)));
  }

  return score;
}

export function matchAddonRate(
  rules: AddonRateRule[],
  criteria: {
    companyName: string;
    addonPlan: string;
    manufacturer?: string | null;
    model?: string | null;
    fuelType?: string | null;
    city?: string | null;
    ncb?: number | null;
    vehicleAge: number;
  },
): number {
  const candidates = rules.filter(
    (r) =>
      r.is_active &&
      norm(r.company_name) === norm(criteria.companyName) &&
      (!criteria.addonPlan || norm(r.addon_plan) === norm(criteria.addonPlan)),
  );
  let bestScore = -1;
  let bestRate = 0;
  for (const r of candidates) {
    const s = specificityScore(r, criteria);
    if (s > bestScore) {
      bestScore = s;
      bestRate = Number(r.rate) || 0;
    }
  }
  return bestRate;
}

export function matchDiscountRange(
  rules: DiscountRule[],
  criteria: {
    companyName: string;
    manufacturer?: string | null;
    model?: string | null;
    fuelType?: string | null;
    city?: string | null;
    ncb?: number | null;
    vehicleAge: number;
  },
): { minDiscount: number; maxDiscount: number } {
  const candidates = rules.filter(
    (r) => r.is_active && norm(r.company_name) === norm(criteria.companyName),
  );
  let bestScore = -1;
  let minDiscount = 0;
  let maxDiscount = 80;

  for (const r of candidates) {
    const s = specificityScore(r, criteria);
    if (s > bestScore) {
      bestScore = s;
      minDiscount = Number(r.min_discount) || 0;
      maxDiscount = Number(r.max_discount) || 0;
    }
  }

  return { minDiscount, maxDiscount };
}
