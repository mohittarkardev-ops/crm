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
  fuelType?: string | null;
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
  electricalAcc: number;
  nonElectricalAcc: number;
  thirdPartyPremium: number;
  cngKitTp: number;
  paToDriver: number;
  paToUnnamedPassenger: number;
  paToOwner: number;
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
  const hasCngFuel = (input.fuelType ?? "").toUpperCase().includes("CNG");

  // 1. Basic OD & Offered Discount (discount applies to Basic OD only)
  const basicOdPremium = isTpOnly ? 0 : Math.ceil(idv * (tariffRate / 100));
  const discountAmount = Math.ceil(basicOdPremium * (discountPercent / 100));
  const grossOdPremium = Math.max(0, basicOdPremium - discountAmount);

  // 2. CNG Kit OD: 4% of CNG IDV if specified, or 5% of Gross OD for CNG/Bi-Fuel vehicles
  const cngKitOd = isTpOnly
    ? 0
    : cngIdv > 0
      ? Math.ceil(cngIdv * 0.04)
      : hasCngFuel
        ? Math.ceil(grossOdPremium * 0.05)
        : 0;

  // 3. NCB applies to (Gross OD + CNG Kit OD)
  const ncbAmount = Math.ceil((grossOdPremium + cngKitOd) * (ncbPercent / 100));
  const finalOdPremium = Math.max(0, grossOdPremium + cngKitOd - ncbAmount);

  // 4. AddOn Rate applies to IDV
  const addonPremium = isTpOnly ? 0 : Math.ceil(idv * (addonRatePercent / 100));

  // 5. Accessories, TP & PA
  const electricalAcc = isTpOnly ? 0 : Math.max(0, Number(input.electricalAcc) || 0);
  const nonElectricalAcc = isTpOnly ? 0 : Math.max(0, Number(input.nonElectricalAcc) || 0);
  const thirdPartyPremium = isSaod ? 0 : Math.max(0, Number(input.thirdPartyPremium) || 0);
  const cngKitTp = isSaod ? 0 : Math.max(0, Number(input.cngKitTp) || 0);
  const paToDriver = isSaod ? 0 : Math.max(0, Number(input.paToDriver) || 0);
  const paToUnnamedPassenger = isSaod ? 0 : Math.max(0, Number(input.paToUnnamedPassenger) || 0);
  const paToOwner = isSaod ? 0 : input.addPaToOwner ? Math.max(0, Number(input.paToOwner) || 0) : 0;

  const tpAndAccessoriesTotal = Math.ceil(
    electricalAcc + nonElectricalAcc + thirdPartyPremium + cngKitTp + paToDriver + paToUnnamedPassenger + paToOwner,
  );

  const subtotalBeforeGst = finalOdPremium + addonPremium + fixedBenefit + tpAndAccessoriesTotal;
  const gstAmount = Math.ceil(subtotalBeforeGst * (gstPercent / 100));
  const finalPayablePremium = Math.ceil(subtotalBeforeGst + gstAmount);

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
    electricalAcc,
    nonElectricalAcc,
    thirdPartyPremium,
    cngKitTp,
    paToDriver,
    paToUnnamedPassenger,
    paToOwner,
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

/* -------------------------------------------------------------------------- */
/* IRDA Tariff Own Damage Matrix (% of IDV) & IDV Master Lookup               */
/* -------------------------------------------------------------------------- */

export const ZONE_A_CITIES = new Set([
  "AHMEDABAD",
  "MUMBAI",
  "DELHI",
  "NEW DELHI",
  "KOLKATA",
  "CHENNAI",
  "BENGALURU",
  "BANGALORE",
  "HYDERABAD",
  "PUNE",
]);

export function inferCityZone(cityName?: string | null, explicitZone?: string | null): "A" | "B" {
  const z = (explicitZone ?? "").trim().toUpperCase();
  if (z === "A" || z === "ZONE A") return "A";
  if (z === "B" || z === "ZONE B") return "B";
  const city = (cityName ?? "").trim().toUpperCase();
  return ZONE_A_CITIES.has(city) ? "A" : "B";
}

/**
 * Exact IRDA Private Car Own Damage Base Tariff Rates (% of IDV):
 * - Condition 1: City Zone (Zone A vs Zone B)
 * - Condition 2: Engine Capacity (<= 1000 cc, 1000 - 1500 cc, > 1500 cc)
 * - Condition 3: Vehicle Age (<= 5 yrs, 5 - 10 yrs, > 10 yrs)
 */
export function calculateIrdaTariffRate(input: {
  zone: "A" | "B";
  cubicCapacity?: number | null;
  vehicleAge?: number | null;
}): number {
  const cc = Number(input.cubicCapacity ?? 0) > 0 ? Number(input.cubicCapacity) : 1197;
  const age = Math.max(0, Number(input.vehicleAge ?? 0));
  const isZoneA = input.zone === "A";

  if (cc <= 1000) {
    if (age <= 5) return isZoneA ? 3.127 : 3.039;
    if (age <= 10) return isZoneA ? 3.283 : 3.191;
    return isZoneA ? 3.361 : 3.267;
  }
  if (cc <= 1500) {
    if (age <= 5) return isZoneA ? 3.283 : 3.191;
    if (age <= 10) return isZoneA ? 3.447 : 3.351;
    return isZoneA ? 3.529 : 3.43;
  }
  if (age <= 5) return isZoneA ? 3.44 : 3.343;
  if (age <= 10) return isZoneA ? 3.612 : 3.51;
  return isZoneA ? 3.698 : 3.594;
}

export type MasterIdvEntry = {
  id: string;
  make: string;
  model_variant: string;
  first_year_idv: number;
  cubic_capacity: number | null;
  is_active: boolean;
};

export function matchMasterIdv(
  rules: MasterIdvEntry[],
  criteria: { make?: string | null; model?: string | null; variant?: string | null },
): MasterIdvEntry | null {
  const mk = norm(criteria.make);
  const md = norm(criteria.model);
  const vr = norm(criteria.variant);
  if (!mk || (!md && !vr)) return null;

  const combo = [md, vr].filter(Boolean).join(" ").trim();
  const active = rules.filter((r) => r.is_active && norm(r.make) === mk);
  if (active.length === 0) return null;

  // 1. Exact match on Model + Variant combo
  if (combo) {
    const exact = active.find((r) => norm(r.model_variant) === combo);
    if (exact) return exact;
  }
  // 2. Exact match on Model only
  if (md) {
    const exactMod = active.find((r) => norm(r.model_variant) === md);
    if (exactMod) return exactMod;
  }
  // 3. Partial match where model_variant starts with or contains model + variant
  if (combo) {
    const partial = active.find((r) => {
      const mv = norm(r.model_variant);
      return mv.includes(md) && (!vr || mv.includes(vr));
    });
    if (partial) return partial;
  }
  // 4. Fallback partial match on Model
  if (md) {
    return active.find((r) => norm(r.model_variant).includes(md)) ?? null;
  }
  return null;
}
