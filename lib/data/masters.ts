import { createClient } from "@/lib/supabase/server";
import { pagedRows } from "@/lib/data/helpers";
import { inferCityZone, type MasterIdvEntry } from "@/lib/quote-calculator";
import { EMBEDDED_VEHICLE_CATALOG } from "@/lib/vehicle-catalog";

export type MasterLookupType =
  | "fuel_type"
  | "gst"
  | "discount"
  | "addon"
  | "policy_coverage"
  | "ncb"
  | "motor_policy_type"
  | "insurance_type"
  | "lead_status";

export type MasterLookupSlug =
  | "fuel-type"
  | "gst"
  | "discount"
  | "addon"
  | "policy-coverage"
  | "ncb"
  | "policy-type"
  | "insurance-type"
  | "status";

export const MASTER_LOOKUP_META: Record<
  MasterLookupSlug,
  {
    type: MasterLookupType;
    title: string;
    singular: string;
    description: string;
    hasNumeric?: boolean;
    numericLabel?: string;
    placeholderName?: string;
  }
> = {
  "fuel-type": {
    type: "fuel_type",
    title: "Fuel Type",
    singular: "Fuel type",
    description: "Standardized vehicle fuel categories used across policies, master data, and claims.",
    placeholderName: "e.g. PETROL/CNG",
  },
  gst: {
    type: "gst",
    title: "GST",
    singular: "GST slab",
    description: "Tax percentage slabs applied during premium calculation and quoting.",
    hasNumeric: true,
    numericLabel: "Rate (%)",
    placeholderName: "e.g. 18%",
  },
  discount: {
    type: "discount",
    title: "Discount",
    singular: "Discount slab",
    description: "Predefined OD discount percentages available to advisors and allocation sheets.",
    hasNumeric: true,
    numericLabel: "Discount (%)",
    placeholderName: "e.g. 50%",
  },
  addon: {
    type: "addon",
    title: "AddOn",
    singular: "Add-on cover",
    description: "Individual motor insurance add-on covers (Zero Dep, Engine Protect, RSA, etc.).",
    placeholderName: "e.g. Zero Depreciation",
  },
  "policy-coverage": {
    type: "policy_coverage",
    title: "Policy Coverage",
    singular: "Policy coverage",
    description: "Standardized OD + TP tenure combinations (e.g. 1 Yr OD + 3 Yr TP).",
    placeholderName: "e.g. 1 Yr OD + 1 Yr TP",
  },
  ncb: {
    type: "ncb",
    title: "NCB",
    singular: "NCB slab",
    description: "No Claim Bonus percentage slabs used for renewal and rollover quoting.",
    hasNumeric: true,
    numericLabel: "NCB (%)",
    placeholderName: "e.g. 20%",
  },
  "policy-type": {
    type: "motor_policy_type",
    title: "Policy Type",
    singular: "Policy type",
    description: "Motor policy structures such as SAOD, Package (Comprehensive), and Third Party.",
    placeholderName: "e.g. SAOD",
  },
  "insurance-type": {
    type: "insurance_type",
    title: "Insurance Type",
    singular: "Insurance type",
    description: "Business transaction types: New, Renewal, Rollover, or Used vehicle.",
    placeholderName: "e.g. Renewal",
  },
  status: {
    type: "lead_status",
    title: "Status",
    singular: "Status",
    description: "Standardized renewal and lead progression statuses across CRM workflows.",
    placeholderName: "e.g. Quote Sent",
  },
};

export type MasterLookupRow = {
  id: string;
  master_type: MasterLookupType;
  name: string;
  code: string | null;
  numeric_value: number | null;
  description: string | null;
  sort_order: number;
  is_active: boolean;
};

export type MasterCityRow = {
  id: string;
  name: string;
  rto_code: string;
  state: string;
  zone: "A" | "B";
  is_active: boolean;
};

export type MasterIdvRow = MasterIdvEntry;

export type CompanyAddress = {
  city: string;
  address: string;
};

export type MasterCompanyRow = {
  id: string;
  name: string;
  logo_url: string | null;
  bg_color: string | null;
  text_color: string | null;
  saod_benefits: number | null;
  package_benefits: number | null;
  pa_to_owner?: number | null;
  brochure_url?: string | null;
  addresses: CompanyAddress[];
  is_active: boolean;
};

export type MasterManufacturerRow = {
  id: string;
  name: string;
  category: "2W" | "4W" | "CW";
  is_popular: boolean;
  is_active: boolean;
};

export type MasterModelVariantRow = {
  id: string;
  category: "2W" | "4W" | "CW";
  make: string;
  model: string;
  variant: string;
  cubic_capacity: number | null;
  fuel_type: string | null;
  seating_capacity: number | null;
  body_type: string | null;
  is_popular: boolean;
  is_active: boolean;
};

export type MasterAddonPlanRow = {
  id: string;
  name: string;
  insurer_id: string | null;
  insurer_name?: string | null;
  addons: string[];
  rate: number | null;
  description: string | null;
  is_active: boolean;
};

export type MasterDataRow = {
  id: string;
  allocated_to_user: string | null;
  registration_no: string;
  date_of_registration: string | null;
  insurance_due_date: string | null;
  owner_name: string | null;
  permanent_address: string | null;
  contact_number: string | null;
  chassis_no: string | null;
  engine_no: string | null;
  cubic_capacity: number | null;
  manufacturer_name: string | null;
  model: string | null;
  variant: string | null;
  idv: number | null;
  tariff_rate: number | null;
  cng_idv: number | null;
  fuel_type: string | null;
  insurance_company_name: string | null;
  ncb: number | null;
  insurance_type: string | null;
  policy_number: string | null;
  policy_type: string | null;
  electrical_acc: number | null;
  non_electrical_acc: number | null;
  third_party_premium: number | null;
  cng_kit_tp: number | null;
  pa_to_driver: number | null;
  pa_to_unnamed_passenger_driver: number | null;
  pa_to_owner: number | null;
  previous_year_premium: number | null;
  yom: number | null;
  policy_no_and_code: string | null;
  renewal_status: string | null;
  previous_claim_amount: number | null;
  previous_ncb: number | null;
  alternate_mobile: string | null;
  payment_link: string | null;
  is_hot: boolean;
  add_pa_to_owner: boolean;
  discount: number | null;
  maximum_discount: number | null;
  addon_rate: number | null;
  addon_plan: string | null;
  fix_premium: number | null;
  city: string | null;
  vehicle_age: number | null;
  created_at: string;
};

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("does not exist")) ||
    Boolean(error.message?.includes("schema cache"))
  );
}

export async function getMasterLookups(
  type?: MasterLookupType,
): Promise<{ rows: MasterLookupRow[]; missingTable: boolean }> {
  const db = await createClient();
  let query = db
    .from("master_lookups")
    .select("id, master_type, name, code, numeric_value, description, sort_order, is_active")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (type) query = query.eq("master_type", type);

  const { data, error } = await query;
  if (isMissingTable(error)) return { rows: [], missingTable: true };
  if (error) throw new Error(`Master lookups: ${error.message}`);

  return {
    rows: (data ?? []).map((r) => ({
      id: r.id as string,
      master_type: r.master_type as MasterLookupType,
      name: r.name as string,
      code: (r.code as string | null) ?? null,
      numeric_value: r.numeric_value === null || r.numeric_value === undefined ? null : Number(r.numeric_value),
      description: (r.description as string | null) ?? null,
      sort_order: Number(r.sort_order ?? 100),
      is_active: Boolean(r.is_active),
    })),
    missingTable: false,
  };
}

export async function getMasterCities(): Promise<{ rows: MasterCityRow[]; missingTable: boolean }> {
  const db = await createClient();
  const ext = await db
    .from("master_cities")
    .select("id, name, rto_code, state, zone, is_active")
    .order("name", { ascending: true });

  const { data, error } =
    ext.error && /zone|column/i.test(ext.error.message || "")
      ? await db.from("master_cities").select("id, name, rto_code, state, is_active").order("name", { ascending: true })
      : ext;

  if (isMissingTable(error)) return { rows: [], missingTable: true };
  if (error) throw new Error(`Master cities: ${error.message}`);

  return {
    rows: (data ?? []).map((r) => {
      const row = r as { id: string; name: string; rto_code: string; state?: string | null; zone?: string | null; is_active: boolean };
      return {
        id: row.id,
        name: row.name,
        rto_code: row.rto_code,
        state: row.state ?? "Gujarat",
        zone: inferCityZone(row.name, row.zone),
        is_active: Boolean(row.is_active),
      };
    }),
    missingTable: false,
  };
}

export async function getMasterIdvs(): Promise<{ rows: MasterIdvRow[]; missingTable: boolean }> {
  const db = await createClient();
  const { data, error } = await db
    .from("master_idvs")
    .select("id, make, model_variant, first_year_idv, cubic_capacity, is_active")
    .order("make", { ascending: true })
    .order("model_variant", { ascending: true });
  if (isMissingTable(error)) return { rows: [], missingTable: true };
  if (error) throw new Error(`IDV Master: ${error.message}`);

  return {
    rows: (data ?? []).map((r) => ({
      id: r.id as string,
      make: r.make as string,
      model_variant: r.model_variant as string,
      first_year_idv: Number(r.first_year_idv ?? 0),
      cubic_capacity: r.cubic_capacity === null || r.cubic_capacity === undefined ? null : Number(r.cubic_capacity),
      is_active: Boolean(r.is_active),
    })),
    missingTable: false,
  };
}

export async function getMasterCompanies(): Promise<{ rows: MasterCompanyRow[]; missingColumns: boolean }> {
  const db = await createClient();
  const extended = await db
    .from("insurers")
    .select("*")
    .order("name", { ascending: true });

  if (extended.error && (extended.error.code === "42703" || extended.error.message?.includes("column"))) {
    const basic = await db.from("insurers").select("id, name, logo_url").order("name", { ascending: true });
    if (basic.error) throw new Error(`Companies: ${basic.error.message}`);
    return {
      rows: (basic.data ?? []).map((r) => ({
        id: r.id as string,
        name: r.name as string,
        logo_url: (r.logo_url as string | null) ?? null,
        bg_color: null,
        text_color: null,
        saod_benefits: null,
        package_benefits: null,
        addresses: [],
        is_active: true,
      })),
      missingColumns: true,
    };
  }

  if (extended.error) throw new Error(`Companies: ${extended.error.message}`);

  return {
    rows: (extended.data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      logo_url: (r.logo_url as string | null) ?? null,
      bg_color: (r.bg_color as string | null) ?? null,
      text_color: (r.text_color as string | null) ?? null,
      saod_benefits: r.saod_benefits === null || r.saod_benefits === undefined ? null : Number(r.saod_benefits),
      package_benefits:
        r.package_benefits === null || r.package_benefits === undefined ? null : Number(r.package_benefits),
      pa_to_owner: r.pa_to_owner === null || r.pa_to_owner === undefined ? null : Number(r.pa_to_owner),
      brochure_url: (r.brochure_url as string | null) ?? null,
      addresses: Array.isArray(r.addresses) ? (r.addresses as CompanyAddress[]) : [],
      is_active: r.is_active === undefined ? true : Boolean(r.is_active),
    })),
    missingColumns: extended.data?.[0] ? !("bg_color" in extended.data[0]) : false,
  };
}

export async function getMasterManufacturers(): Promise<{ rows: MasterManufacturerRow[]; missingTable: boolean }> {
  const db = await createClient();
  const { data, error } = await db
    .from("master_manufacturers")
    .select("id, name, category, is_popular, is_active")
    .order("is_popular", { ascending: false })
    .order("name", { ascending: true });
  if (isMissingTable(error)) return { rows: [], missingTable: true };
  if (error) throw new Error(`Master manufacturers: ${error.message}`);

  return {
    rows: (data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      category: r.category as "2W" | "4W" | "CW",
      is_popular: Boolean(r.is_popular),
      is_active: Boolean(r.is_active),
    })),
    missingTable: false,
  };
}

export async function getMasterModelsVariants(): Promise<{ rows: MasterModelVariantRow[]; missingColumns: boolean }> {
  const db = await createClient();
  const probe = await db
    .from("vehicle_catalog")
    .select("id, category, make, model, variant, cubic_capacity, fuel_type, seating_capacity, body_type, is_popular, is_active")
    .limit(1);

  if (isMissingTable(probe.error)) {
    return { rows: [], missingColumns: true };
  }

  if (probe.error && (probe.error.code === "42703" || probe.error.message?.includes("column"))) {
    const basicRows = await pagedRows<Record<string, unknown>>(
      (from, to) =>
        db
          .from("vehicle_catalog")
          .select("id, category, make, model, body_type, is_popular, is_active")
          .order("category", { ascending: true })
          .order("make", { ascending: true })
          .order("model", { ascending: true })
          .range(from, to),
      "Model/Variant",
    );
    return {
      rows: basicRows.map((r) => ({
        id: r.id as string,
        category: r.category as "2W" | "4W" | "CW",
        make: r.make as string,
        model: r.model as string,
        variant: "",
        cubic_capacity: null,
        fuel_type: null,
        seating_capacity: null,
        body_type: (r.body_type as string | null) ?? null,
        is_popular: Boolean(r.is_popular),
        is_active: Boolean(r.is_active),
      })),
      missingColumns: true,
    };
  }

  if (probe.error) throw new Error(`Model/Variant: ${probe.error.message}`);
  const rows = await pagedRows<Record<string, unknown>>(
    (from, to) =>
      db
        .from("vehicle_catalog")
        .select("id, category, make, model, variant, cubic_capacity, fuel_type, seating_capacity, body_type, is_popular, is_active")
        .order("category", { ascending: true })
        .order("make", { ascending: true })
        .order("model", { ascending: true })
        .range(from, to),
    "Model/Variant",
  );
  return {
    rows: rows.map((r) => ({
      id: r.id as string,
      category: r.category as "2W" | "4W" | "CW",
      make: r.make as string,
      model: r.model as string,
      variant: (r.variant as string | null) ?? "",
      cubic_capacity: r.cubic_capacity === null || r.cubic_capacity === undefined ? null : Number(r.cubic_capacity),
      fuel_type: (r.fuel_type as string | null) ?? null,
      seating_capacity:
        r.seating_capacity === null || r.seating_capacity === undefined ? null : Number(r.seating_capacity),
      body_type: (r.body_type as string | null) ?? null,
      is_popular: Boolean(r.is_popular),
      is_active: Boolean(r.is_active),
    })),
    missingColumns: false,
  };
}

export async function getMasterAddonPlans(): Promise<{ rows: MasterAddonPlanRow[]; missingTable: boolean }> {
  const db = await createClient();
  const { data, error } = await db
    .from("master_addon_plans")
    .select("id, name, insurer_id, addons, rate, description, is_active, insurers(name)")
    .order("name", { ascending: true });
  if (isMissingTable(error)) return { rows: [], missingTable: true };
  if (error) throw new Error(`AddOn plans: ${error.message}`);

  return {
    rows: (data ?? []).map((r) => {
      const ins = Array.isArray(r.insurers) ? r.insurers[0] : r.insurers;
      return {
        id: r.id as string,
        name: r.name as string,
        insurer_id: (r.insurer_id as string | null) ?? null,
        insurer_name: (ins as { name?: string } | null)?.name ?? null,
        addons: Array.isArray(r.addons) ? (r.addons as string[]) : [],
        rate: r.rate === null || r.rate === undefined ? null : Number(r.rate),
        description: (r.description as string | null) ?? null,
        is_active: Boolean(r.is_active),
      };
    }),
    missingTable: false,
  };
}

export async function getMasterDataRows(): Promise<{ rows: MasterDataRow[]; missingTable: boolean }> {
  const db = await createClient();
  const probe = await db.from("master_data").select("id", { head: true, count: "exact" });
  if (isMissingTable(probe.error)) return { rows: [], missingTable: true };

  const records = await pagedRows<MasterDataRow>(
    (from, to) =>
      db
        .from("master_data")
        .select("*")
        .order("insurance_due_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false })
        .range(from, to),
    "Master data",
  );
  return { rows: records, missingTable: false };
}

export type MasterDropdownBundle = {
  fuelTypes: string[];
  cities: { name: string; rtoCode: string; zone: "A" | "B" }[];
  companies: string[];
  manufacturers: string[];
  models: {
    category: "2W" | "4W" | "CW";
    make: string;
    model: string;
    variant: string;
    fuel_type: string | null;
    cubic_capacity: number | null;
  }[];
  ncbs: string[];
  gsts: string[];
  policyTypes: string[];
  insuranceTypes: string[];
  addonPlans: string[];
  discounts: string[];
  statuses: string[];
  idvs: MasterIdvRow[];
};

/**
 * Fetches all active Master dropdown options for use across Policy forms, Master Data forms, Rate Matrices, and Claims.
 */
export async function getMasterDropdownBundle(): Promise<MasterDropdownBundle> {
  const [lookupsRes, citiesRes, companiesRes, mfgRes, modelsRes, plansRes, idvsRes] = await Promise.all([
    getMasterLookups(),
    getMasterCities(),
    getMasterCompanies(),
    getMasterManufacturers(),
    getMasterModelsVariants(),
    getMasterAddonPlans(),
    getMasterIdvs(),
  ]);

  const activeLookups = lookupsRes.rows.filter((r) => r.is_active);
  const byType = (t: MasterLookupType) => activeLookups.filter((r) => r.master_type === t).map((r) => r.name);

  const dbCities = citiesRes.rows
    .filter((c) => c.is_active)
    .map((c) => ({ name: c.name, rtoCode: c.rto_code, zone: c.zone }));
  const dbMfgs = Array.from(new Set(mfgRes.rows.filter((m) => m.is_active).map((m) => m.name)));
  const dbModels = modelsRes.rows
    .filter((m) => m.is_active)
    .map((m) => ({
      category: m.category,
      make: m.make,
      model: m.model,
      variant: m.variant,
      fuel_type: m.fuel_type,
      cubic_capacity: m.cubic_capacity,
    }));

  const fallbackCities: { name: string; rtoCode: string; zone: "A" | "B" }[] = [
    { name: "AHMEDABAD", rtoCode: "GJ01", zone: "A" },
    { name: "MAHESANA", rtoCode: "GJ02", zone: "B" },
    { name: "RAJKOT", rtoCode: "GJ03", zone: "B" },
    { name: "SURAT", rtoCode: "GJ05", zone: "B" },
    { name: "VADODARA", rtoCode: "GJ06", zone: "B" },
    { name: "VALSAD", rtoCode: "GJ15", zone: "B" },
    { name: "GANDHINAGAR", rtoCode: "GJ18", zone: "B" },
  ];
  const fallbackMfgs = Array.from(new Set(EMBEDDED_VEHICLE_CATALOG.map((e) => e.make))).sort();

  return {
    fuelTypes: byType("fuel_type").length > 0 ? byType("fuel_type") : ["PETROL", "DIESEL", "PETROL/CNG", "CNG", "ELECTRIC"],
    cities: dbCities.length > 0 ? dbCities : fallbackCities,
    companies: companiesRes.rows.filter((c) => c.is_active).map((c) => c.name),
    manufacturers: dbMfgs.length > 0 ? dbMfgs : fallbackMfgs,
    models: dbModels,
    ncbs: byType("ncb").length > 0 ? byType("ncb") : ["0%", "20%", "25%", "35%", "45%", "50%"],
    gsts: byType("gst").length > 0 ? byType("gst") : ["0%", "5%", "12%", "18%", "28%"],
    policyTypes: byType("motor_policy_type").length > 0 ? byType("motor_policy_type") : ["SAOD", "Package", "Third Party (TP)"],
    insuranceTypes: byType("insurance_type").length > 0 ? byType("insurance_type") : ["New", "Renewal", "Rollover", "Used"],
    addonPlans: plansRes.rows.filter((p) => p.is_active).map((p) => p.name),
    discounts: byType("discount").length > 0 ? byType("discount") : ["0%", "10%", "20%", "30%", "40%", "50%", "60%"],
    statuses: byType("lead_status").length > 0 ? byType("lead_status") : ["New", "Interested", "Re Follow Up", "Lost"],
    idvs: idvsRes.rows.filter((i) => i.is_active),
  };
}
