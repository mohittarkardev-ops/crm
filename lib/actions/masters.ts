"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/module-types";
import { audit, authorize, dbMessage, done, fail, text } from "@/lib/actions/shared";
import type { CompanyAddress, MasterLookupSlug, MasterLookupType } from "@/lib/data/masters";
import { inferCityZone } from "@/lib/quote-calculator";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function boolVal(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  const s = String(v ?? "").trim().toLowerCase();
  return s === "yes" || s === "true" || s === "1" || s === "y";
}

function dateOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/* -------------------------------------------------------------------------- */
/* 1. Unified Lookup Masters                                                  */
/* -------------------------------------------------------------------------- */

export async function saveMasterLookup(
  payload: {
    id?: string;
    master_type: MasterLookupType;
    name: string;
    code?: string;
    numeric_value?: number | null;
    description?: string;
    sort_order?: number;
    is_active?: boolean;
  },
): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  const staff = auth.staff;

  const name = payload.name.trim();
  if (!name) return fail("Name is required.");

  const db = await createClient();
  const row = {
    master_type: payload.master_type,
    name,
    code: payload.code?.trim() || null,
    numeric_value: payload.numeric_value ?? null,
    description: payload.description?.trim() || null,
    sort_order: payload.sort_order ?? 100,
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("master_lookups").update(row).eq("id", payload.id).select("id").single();
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, staff.id, "master_lookup.update", "master_lookups", payload.id);
    revalidatePath("/masters", "layout");
    return done("Master entry updated.");
  }

  const res = await db.from("master_lookups").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, staff.id, "master_lookup.create", "master_lookups", res.data.id as string);
  revalidatePath("/masters", "layout");
  return done("Master entry added.");
}

export async function deleteMasterLookup(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid entry ID.");

  const db = await createClient();
  const res = await db.from("master_lookups").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "master_lookup.delete", "master_lookups", id);
  revalidatePath("/masters", "layout");
  return done("Entry removed.");
}

/* -------------------------------------------------------------------------- */
/* 2. Master Cities                                                           */
/* -------------------------------------------------------------------------- */

export async function saveMasterCity(payload: {
  id?: string;
  name: string;
  rto_code: string;
  state: string;
  zone?: "A" | "B";
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  const name = payload.name.trim().toUpperCase();
  const rto_code = payload.rto_code.trim().toUpperCase();
  const state = payload.state.trim() || "Gujarat";
  const zone = inferCityZone(name, payload.zone);
  if (!name || !rto_code) return fail("City name and RTO code are required.");

  const db = await createClient();
  const row = {
    name,
    rto_code,
    state,
    zone,
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  if (payload.id && UUID.test(payload.id)) {
    let res = await db.from("master_cities").update(row).eq("id", payload.id);
    if (res.error && /zone|column/i.test(res.error.message || "")) {
      const { zone: _z, ...compat } = row;
      res = await db.from("master_cities").update(compat).eq("id", payload.id);
    }
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "master_city.update", "master_cities", payload.id);
    revalidatePath("/masters/city");
    return done("City updated.");
  }

  let res = await db.from("master_cities").insert(row).select("id").single();
  if (res.error && /zone|column/i.test(res.error.message || "")) {
    const { zone: _z, ...compat } = row;
    res = await db.from("master_cities").insert(compat).select("id").single();
  }
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "master_city.create", "master_cities", res.data.id as string);
  revalidatePath("/masters/city");
  return done("City added.");
}

export async function deleteMasterCity(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid city ID.");

  const db = await createClient();
  const res = await db.from("master_cities").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "master_city.delete", "master_cities", id);
  revalidatePath("/masters/city");
  return done("City deleted.");
}

/* -------------------------------------------------------------------------- */
/* 3. Company Master (Insurers)                                               */
/* -------------------------------------------------------------------------- */

export async function saveMasterCompany(payload: {
  id?: string;
  name: string;
  logo_url?: string | null;
  bg_color?: string | null;
  text_color?: string | null;
  saod_benefits?: number | null;
  package_benefits?: number | null;
  pa_to_owner?: number | null;
  brochure_url?: string | null;
  addresses?: CompanyAddress[];
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  const name = payload.name.trim();
  if (!name) return fail("Company name is required.");

  const db = await createClient();
  const row = {
    name,
    logo_url: payload.logo_url?.trim() || null,
    bg_color: payload.bg_color?.trim() || null,
    text_color: payload.text_color?.trim() || null,
    saod_benefits: payload.saod_benefits ?? null,
    package_benefits: payload.package_benefits ?? null,
    pa_to_owner: payload.pa_to_owner ?? null,
    brochure_url: payload.brochure_url?.trim() || null,
    addresses: payload.addresses ?? [],
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("insurers").update(row).eq("id", payload.id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "insurer.update", "insurers", payload.id);
    revalidatePath("/masters/company");
    revalidatePath("/policies");
    return done("Company updated.");
  }

  const res = await db.from("insurers").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "insurer.create", "insurers", res.data.id as string);
  revalidatePath("/masters/company");
  revalidatePath("/policies");
  return done("Company added.");
}

export async function deleteMasterCompany(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid company ID.");

  const db = await createClient();
  const res = await db.from("insurers").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "insurer.delete", "insurers", id);
  revalidatePath("/masters/company");
  return done("Company removed.");
}

/* -------------------------------------------------------------------------- */
/* 4. Manufacturer Master                                                     */
/* -------------------------------------------------------------------------- */

export async function saveMasterManufacturer(payload: {
  id?: string;
  name: string;
  category: "2W" | "4W" | "CW";
  is_popular?: boolean;
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  const name = payload.name.trim();
  if (!name) return fail("Manufacturer name is required.");

  const db = await createClient();
  const row = {
    name,
    category: payload.category,
    is_popular: payload.is_popular ?? false,
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("master_manufacturers").update(row).eq("id", payload.id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "manufacturer.update", "master_manufacturers", payload.id);
    revalidatePath("/masters/manufacturer");
    return done("Manufacturer updated.");
  }

  const res = await db.from("master_manufacturers").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "manufacturer.create", "master_manufacturers", res.data.id as string);
  revalidatePath("/masters/manufacturer");
  return done("Manufacturer added.");
}

export async function deleteMasterManufacturer(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid manufacturer ID.");

  const db = await createClient();
  const res = await db.from("master_manufacturers").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "manufacturer.delete", "master_manufacturers", id);
  revalidatePath("/masters/manufacturer");
  return done("Manufacturer deleted.");
}

/* -------------------------------------------------------------------------- */
/* 5. Model / Variant Master (vehicle_catalog)                                */
/* -------------------------------------------------------------------------- */

export async function saveMasterModelVariant(payload: {
  id?: string;
  category: "2W" | "4W" | "CW";
  make: string;
  model: string;
  variant?: string;
  cubic_capacity?: number | null;
  fuel_type?: string | null;
  seating_capacity?: number | null;
  body_type?: string | null;
  is_popular?: boolean;
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  const make = payload.make.trim();
  const model = payload.model.trim();
  if (!make || !model) return fail("Manufacturer and model are required.");

  const db = await createClient();
  const row = {
    category: payload.category,
    make,
    model,
    variant: (payload.variant ?? "").trim(),
    cubic_capacity: payload.cubic_capacity ?? null,
    fuel_type: payload.fuel_type?.trim() || null,
    seating_capacity: payload.seating_capacity ?? null,
    body_type: payload.body_type?.trim() || null,
    is_popular: payload.is_popular ?? false,
    is_active: payload.is_active ?? true,
  };

  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("vehicle_catalog").update(row).eq("id", payload.id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "vehicle_catalog.update", "vehicle_catalog", payload.id);
    revalidatePath("/masters/model-variant");
    return done("Model / variant updated.");
  }

  const res = await db.from("vehicle_catalog").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "vehicle_catalog.create", "vehicle_catalog", res.data.id as string);
  revalidatePath("/masters/model-variant");
  return done("Model / variant added.");
}

export async function deleteMasterModelVariant(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid model ID.");

  const db = await createClient();
  const res = await db.from("vehicle_catalog").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "vehicle_catalog.delete", "vehicle_catalog", id);
  revalidatePath("/masters/model-variant");
  return done("Model / variant deleted.");
}

/* -------------------------------------------------------------------------- */
/* 6. AddOn Plan Master                                                       */
/* -------------------------------------------------------------------------- */

export async function saveMasterAddonPlan(payload: {
  id?: string;
  name: string;
  insurer_id?: string | null;
  addons: string[];
  rate?: number | null;
  description?: string | null;
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  const name = payload.name.trim();
  if (!name) return fail("Plan name is required.");

  const db = await createClient();
  const row = {
    name,
    insurer_id: payload.insurer_id && UUID.test(payload.insurer_id) ? payload.insurer_id : null,
    addons: payload.addons,
    rate: payload.rate ?? null,
    description: payload.description?.trim() || null,
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("master_addon_plans").update(row).eq("id", payload.id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "addon_plan.update", "master_addon_plans", payload.id);
    revalidatePath("/masters/addon-plan");
    return done("AddOn plan updated.");
  }

  const res = await db.from("master_addon_plans").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "addon_plan.create", "master_addon_plans", res.data.id as string);
  revalidatePath("/masters/addon-plan");
  return done("AddOn plan added.");
}

export async function deleteMasterAddonPlan(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid plan ID.");

  const db = await createClient();
  const res = await db.from("master_addon_plans").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "addon_plan.delete", "master_addon_plans", id);
  revalidatePath("/masters/addon-plan");
  return done("AddOn plan deleted.");
}

/* -------------------------------------------------------------------------- */
/* 7. 46-Column Master Data Table CRUD & Sheet Importer                       */
/* -------------------------------------------------------------------------- */

export async function saveMasterDataRecord(payload: Record<string, unknown>): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  const regNo = String(payload.registration_no ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!regNo) return fail("Registration No is required.");

  const row = {
    allocated_to_user: text({ get: (k: string) => (payload[k] as string) ?? null } as unknown as FormData, "allocated_to_user") || null,
    registration_no: regNo,
    date_of_registration: dateOrNull(payload.date_of_registration),
    insurance_due_date: dateOrNull(payload.insurance_due_date),
    owner_name: String(payload.owner_name ?? "").trim() || null,
    permanent_address: String(payload.permanent_address ?? "").trim() || null,
    contact_number: String(payload.contact_number ?? "").trim() || null,
    chassis_no: String(payload.chassis_no ?? "").trim().toUpperCase() || null,
    engine_no: String(payload.engine_no ?? "").trim().toUpperCase() || null,
    cubic_capacity: numOrNull(payload.cubic_capacity),
    manufacturer_name: String(payload.manufacturer_name ?? "").trim() || null,
    model: String(payload.model ?? "").trim() || null,
    variant: String(payload.variant ?? "").trim() || null,
    idv: numOrNull(payload.idv),
    tariff_rate: numOrNull(payload.tariff_rate),
    cng_idv: numOrNull(payload.cng_idv),
    fuel_type: String(payload.fuel_type ?? "").trim() || null,
    insurance_company_name: String(payload.insurance_company_name ?? "").trim() || null,
    ncb: numOrNull(payload.ncb),
    insurance_type: String(payload.insurance_type ?? "").trim() || null,
    policy_number: String(payload.policy_number ?? "").trim() || null,
    policy_type: String(payload.policy_type ?? "").trim() || null,
    electrical_acc: numOrNull(payload.electrical_acc) ?? 0,
    non_electrical_acc: numOrNull(payload.non_electrical_acc) ?? 0,
    third_party_premium: numOrNull(payload.third_party_premium) ?? 0,
    cng_kit_tp: numOrNull(payload.cng_kit_tp) ?? 0,
    pa_to_driver: numOrNull(payload.pa_to_driver) ?? 0,
    pa_to_unnamed_passenger_driver: numOrNull(payload.pa_to_unnamed_passenger_driver) ?? 0,
    pa_to_owner: numOrNull(payload.pa_to_owner) ?? 0,
    previous_year_premium: numOrNull(payload.previous_year_premium),
    yom: numOrNull(payload.yom),
    policy_no_and_code: String(payload.policy_no_and_code ?? "").trim() || null,
    renewal_status: String(payload.renewal_status ?? "").trim() || null,
    previous_claim_amount: numOrNull(payload.previous_claim_amount) ?? 0,
    previous_ncb: numOrNull(payload.previous_ncb) ?? 0,
    alternate_mobile: String(payload.alternate_mobile ?? "").trim() || null,
    payment_link: String(payload.payment_link ?? "").trim() || null,
    is_hot: boolVal(payload.is_hot),
    add_pa_to_owner: boolVal(payload.add_pa_to_owner),
    discount: numOrNull(payload.discount),
    maximum_discount: numOrNull(payload.maximum_discount),
    addon_rate: numOrNull(payload.addon_rate) ?? 0,
    addon_plan: String(payload.addon_plan ?? "").trim() || null,
    fix_premium: numOrNull(payload.fix_premium),
    city: String(payload.city ?? "").trim().toUpperCase() || null,
    vehicle_age: numOrNull(payload.vehicle_age),
    updated_at: new Date().toISOString(),
  };

  const db = await createClient();
  const id = typeof payload.id === "string" ? payload.id : "";

  if (id && UUID.test(id)) {
    const res = await db.from("master_data").update(row).eq("id", id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "master_data.update", "master_data", id);
    revalidatePath("/masters/data");
    return done("Master data record updated.");
  }

  const res = await db.from("master_data").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "master_data.create", "master_data", res.data.id as string);
  revalidatePath("/masters/data");
  return done("Master data record added.");
}

export async function deleteMasterDataRecord(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid record ID.");

  const db = await createClient();
  const res = await db.from("master_data").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "master_data.delete", "master_data", id);
  revalidatePath("/masters/data");
  return done("Master data record deleted.");
}

const SHEET_HEADER_MAP: Record<string, string> = {
  "allocated to user": "allocated_to_user",
  "registration no": "registration_no",
  "date of registration": "date_of_registration",
  "insurance due date": "insurance_due_date",
  "owner name": "owner_name",
  "permanent address": "permanent_address",
  "contact number": "contact_number",
  "chassis no": "chassis_no",
  "engine no": "engine_no",
  "cubic capacity": "cubic_capacity",
  "manufacturer name": "manufacturer_name",
  model: "model",
  variant: "variant",
  "idv (insured declared value)": "idv",
  idv: "idv",
  "tariff rate": "tariff_rate",
  "cng idv": "cng_idv",
  "fuel type": "fuel_type",
  "insurance company name": "insurance_company_name",
  ncb: "ncb",
  "insurance type": "insurance_type",
  "policy number": "policy_number",
  "policy type": "policy_type",
  "electrical acc.": "electrical_acc",
  "electrical acc": "electrical_acc",
  "non - electrical acc.": "non_electrical_acc",
  "non-electrical acc.": "non_electrical_acc",
  "non - electrical acc": "non_electrical_acc",
  "third party premium": "third_party_premium",
  "cng kit tp": "cng_kit_tp",
  "pa to driver": "pa_to_driver",
  "pa to unname passanger & driver": "pa_to_unnamed_passenger_driver",
  "pa to unnamed passenger & driver": "pa_to_unnamed_passenger_driver",
  "pa to owner": "pa_to_owner",
  "previous year premium": "previous_year_premium",
  "yom(year of manufacture)": "yom",
  "yom (year of manufacture)": "yom",
  yom: "yom",
  "policy no and code": "policy_no_and_code",
  "renewal status": "renewal_status",
  "previous claim amount": "previous_claim_amount",
  "previous ncb": "previous_ncb",
  "alternate mobile": "alternate_mobile",
  "payment link": "payment_link",
  "hot(yes/no)": "is_hot",
  "hot (yes/no)": "is_hot",
  "add pa to owner": "add_pa_to_owner",
  discount: "discount",
  "maximum discount": "maximum_discount",
  "addon rate": "addon_rate",
  "addon plan": "addon_plan",
  "fix premium": "fix_premium",
  city: "city",
  "vehicle age": "vehicle_age",
};

const NUMERIC_COLS = new Set([
  "cubic_capacity",
  "idv",
  "tariff_rate",
  "cng_idv",
  "ncb",
  "electrical_acc",
  "non_electrical_acc",
  "third_party_premium",
  "cng_kit_tp",
  "pa_to_driver",
  "pa_to_unnamed_passenger_driver",
  "pa_to_owner",
  "previous_year_premium",
  "yom",
  "previous_claim_amount",
  "previous_ncb",
  "discount",
  "maximum_discount",
  "addon_rate",
  "fix_premium",
  "vehicle_age",
]);

const DATE_COLS = new Set(["date_of_registration", "insurance_due_date"]);
const BOOL_COLS = new Set(["is_hot", "add_pa_to_owner"]);

export async function importMasterDataRows(
  rawRows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number; skipped?: number }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return fail("No rows found to import.");
  }

  const mappedRows: Record<string, unknown>[] = [];
  let skipped = 0;

  for (const raw of rawRows) {
    const out: Record<string, unknown> = {};
    const extra: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(raw)) {
      const normKey = k.trim().toLowerCase().replace(/\s+/g, " ");
      const targetCol = SHEET_HEADER_MAP[normKey];
      if (!targetCol) {
        if (v !== null && v !== undefined && String(v).trim() !== "") {
          extra[k.trim()] = v;
        }
        continue;
      }

      if (NUMERIC_COLS.has(targetCol)) {
        out[targetCol] = numOrNull(v);
      } else if (DATE_COLS.has(targetCol)) {
        out[targetCol] = dateOrNull(v);
      } else if (BOOL_COLS.has(targetCol)) {
        out[targetCol] = boolVal(v);
      } else if (targetCol === "registration_no") {
        out[targetCol] = String(v ?? "").trim().toUpperCase().replace(/\s+/g, "");
      } else if (targetCol === "city") {
        out[targetCol] = String(v ?? "").trim().toUpperCase() || null;
      } else {
        const s = String(v ?? "").trim();
        out[targetCol] = s || null;
      }
    }

    if (!out.registration_no) {
      skipped++;
      continue;
    }

    out.extra_data = extra;
    mappedRows.push(out);
  }

  if (mappedRows.length === 0) {
    return fail("Every row was missing a valid Registration No.");
  }

  const db = await createClient();
  const CHUNK = 100;
  let imported = 0;

  for (let i = 0; i < mappedRows.length; i += CHUNK) {
    const chunk = mappedRows.slice(i, i + CHUNK);
    const res = await db.from("master_data").insert(chunk);
    if (res.error) return fail(`Import failed at row ${i + 1}: ${dbMessage(res.error)}`);
    imported += chunk.length;
  }

  await audit(db, auth.staff.id, "master_data.import", "master_data", null);
  revalidatePath("/masters/data");
  return {
    ok: true,
    imported,
    skipped,
    message: `Imported ${imported} master record${imported === 1 ? "" : "s"}${skipped > 0 ? ` (${skipped} skipped)` : ""}.`,
  };
}

/* -------------------------------------------------------------------------- */
/* 8. Bulk Delete & Import for Master Tables (City, Company, Mfg, Model)      */
/* -------------------------------------------------------------------------- */

function pickCol(row: Record<string, unknown>, keys: string[]): string {
  const entries = Object.entries(row);
  for (const k of keys) {
    const target = k.toLowerCase();
    const hit = entries.find(([col]) => col.trim().toLowerCase() === target);
    if (hit && hit[1] !== null && hit[1] !== undefined) {
      const val = String(hit[1]).trim();
      if (val) return val;
    }
  }
  return "";
}

function parseBoolFlag(raw: string, defaultVal = true): boolean {
  if (!raw) return defaultVal;
  const s = raw.trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" || s === "active" || s === "y";
}

function parseCategoryFlag(raw: string): "2W" | "4W" | "CW" {
  const s = raw.trim().toUpperCase();
  if (s === "2W" || s.includes("TWO") || s.includes("BIKE")) return "2W";
  if (s === "CW" || s === "CV" || s.includes("COMM")) return "CW";
  return "4W";
}

async function bulkDeleteFromTable(
  table:
    | "master_cities"
    | "insurers"
    | "master_manufacturers"
    | "vehicle_catalog"
    | "master_addon_plans"
    | "master_lookups"
    | "master_data"
    | "master_idvs",
  ids: string[],
  auditAction: string,
  path: string,
): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  const validIds = Array.from(new Set(ids.filter((id) => UUID.test(id))));
  if (validIds.length === 0) return fail("Select at least one record to delete.");

  const db = await createClient();
  for (let i = 0; i < validIds.length; i += 200) {
    const res = await db.from(table).delete().in("id", validIds.slice(i, i + 200));
    if (res.error) return fail(dbMessage(res.error));
  }
  await audit(db, auth.staff.id, auditAction, table, null);
  revalidatePath(path);
  return done(`Deleted ${validIds.length} record${validIds.length === 1 ? "" : "s"}.`);
}

export async function bulkDeleteMasterCities(ids: string[]): Promise<ActionState> {
  return bulkDeleteFromTable("master_cities", ids, "master_city.bulk_delete", "/masters/city");
}

export async function bulkDeleteMasterCompanies(ids: string[]): Promise<ActionState> {
  const res = await bulkDeleteFromTable("insurers", ids, "insurer.bulk_delete", "/masters/company");
  if (res.ok) revalidatePath("/policies");
  return res;
}

export async function bulkDeleteMasterManufacturers(ids: string[]): Promise<ActionState> {
  return bulkDeleteFromTable("master_manufacturers", ids, "manufacturer.bulk_delete", "/masters/manufacturer");
}

export async function bulkDeleteMasterModels(ids: string[]): Promise<ActionState> {
  return bulkDeleteFromTable("vehicle_catalog", ids, "vehicle_catalog.bulk_delete", "/masters/model-variant");
}

export async function bulkDeleteMasterAddonPlans(ids: string[]): Promise<ActionState> {
  return bulkDeleteFromTable("master_addon_plans", ids, "master_addon_plan.bulk_delete", "/masters/addon-plan");
}

export async function bulkDeleteMasterLookups(ids: string[], slug: MasterLookupSlug): Promise<ActionState> {
  return bulkDeleteFromTable("master_lookups", ids, "master_lookup.bulk_delete", `/masters/${slug}`);
}

export async function bulkDeleteMasterData(ids: string[]): Promise<ActionState> {
  const res = await bulkDeleteFromTable("master_data", ids, "master_data.bulk_delete", "/masters/data");
  if (res.ok) {
    revalidatePath("/leads");
    revalidatePath("/allocation");
  }
  return res;
}

export type ImportRowOutcome = {
  row: number;
  label: string;
  status: "Imported" | "Already Available" | "Skipped";
  message: string;
};

async function insertRowsWithDuplicateReport(
  db: Awaited<ReturnType<typeof createClient>>,
  table: "master_cities" | "insurers" | "master_manufacturers" | "vehicle_catalog" | "master_idvs",
  prepared: { rowNumber: number; label: string; data: Record<string, unknown> }[],
  preSkipped: ImportRowOutcome[],
): Promise<{ imported: number; alreadyAvailable: number; skipped: number; results: ImportRowOutcome[] }> {
  const results: ImportRowOutcome[] = [...preSkipped];
  let imported = 0;
  let alreadyAvailable = 0;
  let skipped = preSkipped.length;

  for (let i = 0; i < prepared.length; i += 100) {
    const slice = prepared.slice(i, i + 100);
    const batchRes = await db.from(table).insert(slice.map((s) => s.data));
    if (!batchRes.error) {
      imported += slice.length;
      for (const s of slice) {
        results.push({ row: s.rowNumber, label: s.label, status: "Imported", message: "Imported successfully" });
      }
      continue;
    }

    // Batch hit a duplicate or row error — process row by row so valid rows still import
    for (const s of slice) {
      const rowRes = await db.from(table).insert(s.data);
      if (!rowRes.error) {
        imported += 1;
        results.push({ row: s.rowNumber, label: s.label, status: "Imported", message: "Imported successfully" });
      } else if (
        rowRes.error.code === "23505" ||
        /duplicate|already exists/i.test(rowRes.error.message || "")
      ) {
        alreadyAvailable += 1;
        results.push({
          row: s.rowNumber,
          label: s.label,
          status: "Already Available",
          message: "This record already available",
        });
      } else {
        skipped += 1;
        results.push({
          row: s.rowNumber,
          label: s.label,
          status: "Skipped",
          message: dbMessage(rowRes.error),
        });
      }
    }
  }

  results.sort((a, b) => a.row - b.row);
  return { imported, alreadyAvailable, skipped, results };
}

export async function importMasterCities(
  rows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number; alreadyAvailable?: number; skipped?: number; results?: ImportRowOutcome[] }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!Array.isArray(rows) || rows.length === 0) return fail("No rows found in file.");

  const prepared: { rowNumber: number; label: string; data: Record<string, unknown> }[] = [];
  const preSkipped: ImportRowOutcome[] = [];
  rows.forEach((r, idx) => {
    const rowNumber = idx + 1;
    const name = pickCol(r, ["name", "city", "city name", "city_name"]).toUpperCase();
    const rto_code = pickCol(r, ["rto_code", "rto code", "rto", "code"]).toUpperCase();
    const state = pickCol(r, ["state", "state name"]) || "Gujarat";
    if (!name || !rto_code) {
      preSkipped.push({
        row: rowNumber,
        label: name || rto_code || `Row ${rowNumber}`,
        status: "Skipped",
        message: "Missing City Name or RTO Code",
      });
      return;
    }
    prepared.push({
      rowNumber,
      label: `${name} (${rto_code})`,
      data: {
        name,
        rto_code,
        state,
        zone: inferCityZone(name, pickCol(r, ["zone", "city zone", "tariff zone"])),
        is_active: parseBoolFlag(pickCol(r, ["is_active", "active", "status"]), true),
        updated_at: new Date().toISOString(),
      },
    });
  });
  if (prepared.length === 0) return fail("Every row was missing City Name or RTO Code.");

  const db = await createClient();
  const out = await insertRowsWithDuplicateReport(db, "master_cities", prepared, preSkipped);
  if (out.imported > 0) {
    await audit(db, auth.staff.id, "master_city.import", "master_cities", null);
    revalidatePath("/masters/city");
  }
  return {
    ok: true,
    ...out,
    message: `Imported ${out.imported} cit${out.imported === 1 ? "y" : "ies"}${out.alreadyAvailable ? `, ${out.alreadyAvailable} already available` : ""}${out.skipped ? `, ${out.skipped} skipped` : ""}.`,
  };
}

export async function importMasterCompanies(
  rows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number; alreadyAvailable?: number; skipped?: number; results?: ImportRowOutcome[] }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!Array.isArray(rows) || rows.length === 0) return fail("No rows found in file.");

  const prepared: { rowNumber: number; label: string; data: Record<string, unknown> }[] = [];
  const preSkipped: ImportRowOutcome[] = [];
  rows.forEach((r, idx) => {
    const rowNumber = idx + 1;
    const name = pickCol(r, ["name", "company", "company name", "insurer", "insurer name"]);
    if (!name) {
      preSkipped.push({
        row: rowNumber,
        label: `Row ${rowNumber}`,
        status: "Skipped",
        message: "Missing Company Name",
      });
      return;
    }
    const saodRaw = pickCol(r, ["saod_benefits", "saod benefits", "saod"]);
    const pkgRaw = pickCol(r, ["package_benefits", "package benefits", "package"]);
    const paRaw = pickCol(r, ["pa_to_owner", "pa to owner", "pa"]);
    prepared.push({
      rowNumber,
      label: name,
      data: {
        name,
        logo_url: pickCol(r, ["logo_url", "logo url", "logo"]) || null,
        bg_color: pickCol(r, ["bg_color", "bg color", "brand color"]) || null,
        text_color: pickCol(r, ["text_color", "text color"]) || null,
        saod_benefits: saodRaw ? Number(saodRaw) || 0 : null,
        package_benefits: pkgRaw ? Number(pkgRaw) || 0 : null,
        pa_to_owner: paRaw ? Number(paRaw) || 0 : null,
        brochure_url: pickCol(r, ["brochure_url", "brochure url", "brochure"]) || null,
        is_active: parseBoolFlag(pickCol(r, ["is_active", "active", "status"]), true),
        updated_at: new Date().toISOString(),
      },
    });
  });
  if (prepared.length === 0) return fail("Every row was missing Company Name.");

  const db = await createClient();
  const out = await insertRowsWithDuplicateReport(db, "insurers", prepared, preSkipped);
  if (out.imported > 0) {
    await audit(db, auth.staff.id, "insurer.import", "insurers", null);
    revalidatePath("/masters/company");
    revalidatePath("/policies");
  }
  return {
    ok: true,
    ...out,
    message: `Imported ${out.imported} compan${out.imported === 1 ? "y" : "ies"}${out.alreadyAvailable ? `, ${out.alreadyAvailable} already available` : ""}${out.skipped ? `, ${out.skipped} skipped` : ""}.`,
  };
}

export async function importMasterManufacturers(
  rows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number; alreadyAvailable?: number; skipped?: number; results?: ImportRowOutcome[] }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!Array.isArray(rows) || rows.length === 0) return fail("No rows found in file.");

  const prepared: { rowNumber: number; label: string; data: Record<string, unknown> }[] = [];
  const preSkipped: ImportRowOutcome[] = [];
  rows.forEach((r, idx) => {
    const rowNumber = idx + 1;
    const name = pickCol(r, ["name", "manufacturer", "manufacturer name", "make"]);
    if (!name) {
      preSkipped.push({
        row: rowNumber,
        label: `Row ${rowNumber}`,
        status: "Skipped",
        message: "Missing Manufacturer Name",
      });
      return;
    }
    prepared.push({
      rowNumber,
      label: name,
      data: {
        name,
        category: parseCategoryFlag(pickCol(r, ["category", "type", "segment"])),
        is_popular: parseBoolFlag(pickCol(r, ["is_popular", "popular"]), false),
        is_active: parseBoolFlag(pickCol(r, ["is_active", "active", "status"]), true),
        updated_at: new Date().toISOString(),
      },
    });
  });
  if (prepared.length === 0) return fail("Every row was missing Manufacturer Name.");

  const db = await createClient();
  const out = await insertRowsWithDuplicateReport(db, "master_manufacturers", prepared, preSkipped);
  if (out.imported > 0) {
    await audit(db, auth.staff.id, "manufacturer.import", "master_manufacturers", null);
    revalidatePath("/masters/manufacturer");
  }
  return {
    ok: true,
    ...out,
    message: `Imported ${out.imported} manufacturer${out.imported === 1 ? "" : "s"}${out.alreadyAvailable ? `, ${out.alreadyAvailable} already available` : ""}${out.skipped ? `, ${out.skipped} skipped` : ""}.`,
  };
}

export async function importMasterModels(
  rows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number; alreadyAvailable?: number; skipped?: number; results?: ImportRowOutcome[] }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!Array.isArray(rows) || rows.length === 0) return fail("No rows found in file.");

  const prepared: { rowNumber: number; label: string; data: Record<string, unknown> }[] = [];
  const preSkipped: ImportRowOutcome[] = [];
  rows.forEach((r, idx) => {
    const rowNumber = idx + 1;
    const make = pickCol(r, ["make", "manufacturer", "manufacturer name"]);
    const model = pickCol(r, ["model", "model name"]);
    if (!make || !model) {
      preSkipped.push({
        row: rowNumber,
        label: [make, model].filter(Boolean).join(" ") || `Row ${rowNumber}`,
        status: "Skipped",
        message: "Missing Manufacturer or Model",
      });
      return;
    }
    prepared.push({
      rowNumber,
      label: `${make} · ${model}`,
      data: {
        category: parseCategoryFlag(pickCol(r, ["category", "type", "segment"])),
        make,
        model,
        variant: pickCol(r, ["variant"]) || "",
        fuel_type: pickCol(r, ["fuel_type", "fuel type", "fuel"]) || null,
        body_type: pickCol(r, ["body_type", "body type", "body"]) || null,
        is_popular: parseBoolFlag(pickCol(r, ["is_popular", "popular"]), false),
        is_active: parseBoolFlag(pickCol(r, ["is_active", "active", "status"]), true),
      },
    });
  });
  if (prepared.length === 0) return fail("Every row was missing Manufacturer or Model.");

  const db = await createClient();
  const out = await insertRowsWithDuplicateReport(db, "vehicle_catalog", prepared, preSkipped);
  if (out.imported > 0) {
    await audit(db, auth.staff.id, "vehicle_catalog.import", "vehicle_catalog", null);
    revalidatePath("/masters/model-variant");
  }
  return {
    ok: true,
    ...out,
    message: `Imported ${out.imported} model${out.imported === 1 ? "" : "s"}${out.alreadyAvailable ? `, ${out.alreadyAvailable} already available` : ""}${out.skipped ? `, ${out.skipped} skipped` : ""}.`,
  };
}

/* -------------------------------------------------------------------------- */
/* 7. IDV Master CRUD, Bulk Delete & Import                                   */
/* -------------------------------------------------------------------------- */

export async function saveMasterIdv(payload: {
  id?: string;
  make: string;
  model_variant: string;
  first_year_idv: number;
  cubic_capacity?: number | null;
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  const make = payload.make.trim().toUpperCase();
  const model_variant = payload.model_variant.trim().toUpperCase();
  const first_year_idv = Number(payload.first_year_idv);
  if (!make || !model_variant) return fail("Make and Model & Variant are required.");
  if (!Number.isFinite(first_year_idv) || first_year_idv <= 0) {
    return fail("Enter a valid positive 1st Year Vehicle IDV.");
  }

  const db = await createClient();
  const row = {
    make,
    model_variant,
    first_year_idv,
    cubic_capacity: payload.cubic_capacity ? Number(payload.cubic_capacity) : null,
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("master_idvs").update(row).eq("id", payload.id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "master_idv.update", "master_idvs", payload.id);
    revalidatePath("/masters/idv");
    return done("IDV entry updated.");
  }

  const res = await db.from("master_idvs").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "master_idv.create", "master_idvs", res.data.id as string);
  revalidatePath("/masters/idv");
  return done("IDV entry added.");
}

export async function deleteMasterIdv(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid IDV entry ID.");

  const db = await createClient();
  const res = await db.from("master_idvs").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "master_idv.delete", "master_idvs", id);
  revalidatePath("/masters/idv");
  return done("IDV entry deleted.");
}

export async function bulkDeleteMasterIdvs(ids: string[]): Promise<ActionState> {
  return bulkDeleteFromTable("master_idvs", ids, "master_idv.bulk_delete", "/masters/idv");
}

export async function importMasterIdvs(
  rows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number; alreadyAvailable?: number; skipped?: number; results?: ImportRowOutcome[] }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!Array.isArray(rows) || rows.length === 0) return fail("No rows found in file.");

  const prepared: { rowNumber: number; label: string; data: Record<string, unknown> }[] = [];
  const preSkipped: ImportRowOutcome[] = [];

  rows.forEach((r, idx) => {
    const rowNumber = idx + 1;
    const make = pickCol(r, ["make", "manufacturer", "manufacturer name"]).toUpperCase();
    const model_variant = pickCol(r, [
      "model & variant",
      "model & varient",
      "model_variant",
      "model variant",
      "model",
      "variant",
    ]).toUpperCase();
    const idvRaw = pickCol(r, [
      "vehicle idv for 1st year only",
      "vehicle idv for 1st only",
      "first_year_idv",
      "1st year idv",
      "idv",
      "vehicle idv",
      "first year idv",
    ]);
    const first_year_idv = numOrNull(idvRaw);
    if (!make || !model_variant || first_year_idv === null || first_year_idv <= 0) {
      preSkipped.push({
        row: rowNumber,
        label: [make, model_variant].filter(Boolean).join(" · ") || `Row ${rowNumber}`,
        status: "Skipped",
        message: "Missing Make, Model & Variant, or valid 1st Year IDV",
      });
      return;
    }
    const ccRaw = numOrNull(pickCol(r, ["cc", "cubic capacity", "cubic_capacity"]));
    prepared.push({
      rowNumber,
      label: `${make} · ${model_variant}`,
      data: {
        make,
        model_variant,
        first_year_idv,
        cubic_capacity: ccRaw !== null ? Math.round(ccRaw) : null,
        is_active: parseBoolFlag(pickCol(r, ["is_active", "active", "status"]), true),
        updated_at: new Date().toISOString(),
      },
    });
  });

  if (prepared.length === 0) return fail("Every row was missing Make, Model & Variant, or IDV.");

  const db = await createClient();
  const out = await insertRowsWithDuplicateReport(db, "master_idvs", prepared, preSkipped);
  if (out.imported > 0) {
    await audit(db, auth.staff.id, "master_idv.import", "master_idvs", null);
    revalidatePath("/masters/idv");
  }
  return {
    ok: true,
    ...out,
    message: `Imported ${out.imported} IDV entr${out.imported === 1 ? "y" : "ies"}${out.alreadyAvailable ? `, ${out.alreadyAvailable} already available` : ""}${out.skipped ? `, ${out.skipped} skipped` : ""}.`,
  };
}
