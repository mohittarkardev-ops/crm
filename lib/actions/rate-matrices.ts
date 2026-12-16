"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/module-types";
import { audit, authorize, dbMessage, done, fail, normalizeMobile, NOT_ALLOWED, NOT_STAFF, resolveInsurer } from "@/lib/actions/shared";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(/,/g, "").replace(/%/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/* -------------------------------------------------------------------------- */
/* 1. AddOn Rate Matrix CRUD & Import                                         */
/* -------------------------------------------------------------------------- */

export async function saveAddonRateRule(payload: {
  id?: string;
  company_name: string;
  manufacturer_name?: string | null;
  model?: string | null;
  segment?: string | null;
  fuel_type?: string | null;
  vehicle_age: number;
  addon_plan: string;
  rate: number;
  ncb?: number | null;
  city?: string | null;
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  if (!payload.company_name.trim() || !payload.addon_plan.trim()) {
    return fail("Company and AddOn plan are required.");
  }

  const row = {
    company_name: payload.company_name.trim(),
    manufacturer_name: payload.manufacturer_name?.trim() || null,
    model: payload.model?.trim() || null,
    segment: payload.segment?.trim() || null,
    fuel_type: payload.fuel_type?.trim() || null,
    vehicle_age: Number(payload.vehicle_age) || 0,
    addon_plan: payload.addon_plan.trim(),
    rate: Number(payload.rate) || 0,
    ncb: payload.ncb ?? null,
    city: payload.city?.trim().toUpperCase() || null,
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  const db = await createClient();
  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("master_addon_rates").update(row).eq("id", payload.id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "addon_rate.update", "master_addon_rates", payload.id);
    revalidatePath("/masters/addon");
    return done("AddOn rate updated.");
  }

  const res = await db.from("master_addon_rates").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "addon_rate.create", "master_addon_rates", res.data.id as string);
  revalidatePath("/masters/addon");
  return done("AddOn rate added.");
}

export async function deleteAddonRateRule(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid rule ID.");

  const db = await createClient();
  const res = await db.from("master_addon_rates").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  revalidatePath("/masters/addon");
  return done("AddOn rate deleted.");
}

export async function bulkDeleteAddonRateRules(ids: string[]): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  const validIds = Array.from(new Set(ids.filter((id) => UUID.test(id))));
  if (validIds.length === 0) return fail("Select at least one rule to delete.");

  const db = await createClient();
  for (let i = 0; i < validIds.length; i += 200) {
    const res = await db.from("master_addon_rates").delete().in("id", validIds.slice(i, i + 200));
    if (res.error) return fail(dbMessage(res.error));
  }
  await audit(db, auth.staff.id, "addon_rate.bulk_delete", "master_addon_rates", null);
  revalidatePath("/masters/addon");
  return done(`Deleted ${validIds.length} AddOn rate rule${validIds.length === 1 ? "" : "s"}.`);
}

export async function importAddonRateRules(
  rawRows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!rawRows.length) return fail("No rows found.");

  const mapped: Record<string, unknown>[] = [];
  for (const r of rawRows) {
    const get = (...keys: string[]) => {
      for (const [k, v] of Object.entries(r)) {
        const nk = k.trim().toLowerCase();
        if (keys.includes(nk)) return v;
      }
      return undefined;
    };

    const company = String(get("company name", "company", "company_name") ?? "").trim();
    const plan = String(get("addon plan", "addon_plan", "plan") ?? "").trim();
    if (!company || !plan) continue;

    mapped.push({
      company_name: company,
      manufacturer_name: String(get("manufacturer name", "manufacturer", "make") ?? "").trim() || null,
      model: String(get("model") ?? "").trim() || null,
      segment: String(get("segment") ?? "").trim() || null,
      fuel_type: String(get("fuel type", "fuel") ?? "").trim() || null,
      vehicle_age: numOrNull(get("vehicle age in years", "vehicle age", "age")) ?? 0,
      addon_plan: plan,
      rate: numOrNull(get("rate", "addon rate")) ?? 0,
      ncb: numOrNull(get("ncb")),
      city: String(get("city") ?? "").trim().toUpperCase() || null,
      is_active: true,
    });
  }

  if (mapped.length === 0) return fail("No valid AddOn rate rows found.");
  const db = await createClient();
  for (let i = 0; i < mapped.length; i += 200) {
    const res = await db.from("master_addon_rates").insert(mapped.slice(i, i + 200));
    if (res.error) return fail(dbMessage(res.error));
  }
  await audit(db, auth.staff.id, "addon_rate.import", "master_addon_rates", null);
  revalidatePath("/masters/addon");
  return { ok: true, imported: mapped.length, message: `Imported ${mapped.length} AddOn rate rules.` };
}

/* -------------------------------------------------------------------------- */
/* 2. Discount Rule Matrix CRUD & Import                                      */
/* -------------------------------------------------------------------------- */

export async function saveDiscountRule(payload: {
  id?: string;
  company_name: string;
  manufacturer_name?: string | null;
  model?: string | null;
  segment?: string | null;
  fuel_type?: string | null;
  vehicle_age: number;
  min_discount: number;
  max_discount: number;
  ncb?: number | null;
  city?: string | null;
  is_active?: boolean;
}): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;

  if (!payload.company_name.trim()) return fail("Company name is required.");

  const row = {
    company_name: payload.company_name.trim(),
    manufacturer_name: payload.manufacturer_name?.trim() || null,
    model: payload.model?.trim() || null,
    segment: payload.segment?.trim() || null,
    fuel_type: payload.fuel_type?.trim() || null,
    vehicle_age: Number(payload.vehicle_age) || 0,
    min_discount: Number(payload.min_discount) || 0,
    max_discount: Number(payload.max_discount) || 0,
    ncb: payload.ncb ?? null,
    city: payload.city?.trim().toUpperCase() || null,
    is_active: payload.is_active ?? true,
    updated_at: new Date().toISOString(),
  };

  const db = await createClient();
  if (payload.id && UUID.test(payload.id)) {
    const res = await db.from("master_discount_rules").update(row).eq("id", payload.id);
    if (res.error) return fail(dbMessage(res.error));
    await audit(db, auth.staff.id, "discount_rule.update", "master_discount_rules", payload.id);
    revalidatePath("/masters/discount");
    return done("Discount rule updated.");
  }

  const res = await db.from("master_discount_rules").insert(row).select("id").single();
  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "discount_rule.create", "master_discount_rules", res.data.id as string);
  revalidatePath("/masters/discount");
  return done("Discount rule added.");
}

export async function deleteDiscountRule(id: string): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!UUID.test(id)) return fail("Invalid rule ID.");

  const db = await createClient();
  const res = await db.from("master_discount_rules").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));
  revalidatePath("/masters/discount");
  return done("Discount rule deleted.");
}

export async function bulkDeleteDiscountRules(ids: string[]): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  const validIds = Array.from(new Set(ids.filter((id) => UUID.test(id))));
  if (validIds.length === 0) return fail("Select at least one rule to delete.");

  const db = await createClient();
  for (let i = 0; i < validIds.length; i += 200) {
    const res = await db.from("master_discount_rules").delete().in("id", validIds.slice(i, i + 200));
    if (res.error) return fail(dbMessage(res.error));
  }
  await audit(db, auth.staff.id, "discount_rule.bulk_delete", "master_discount_rules", null);
  revalidatePath("/masters/discount");
  return done(`Deleted ${validIds.length} discount rule${validIds.length === 1 ? "" : "s"}.`);
}

export async function importDiscountRules(
  rawRows: Record<string, unknown>[],
): Promise<ActionState & { imported?: number }> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!rawRows.length) return fail("No rows found.");

  const mapped: Record<string, unknown>[] = [];
  for (const r of rawRows) {
    const get = (...keys: string[]) => {
      for (const [k, v] of Object.entries(r)) {
        const nk = k.trim().toLowerCase();
        if (keys.includes(nk)) return v;
      }
      return undefined;
    };

    const company = String(get("company name", "company", "company_name") ?? "").trim();
    if (!company) continue;

    // Support either "75 - 85" range string or separate Min/Max columns
    let minD = numOrNull(get("minimum discount", "min discount", "min_discount")) ?? 0;
    let maxD = numOrNull(get("maximum discount", "max discount", "max_discount")) ?? 0;
    const rangeStr = String(get("discount (in percentage)", "discount") ?? "").trim();
    if (rangeStr && rangeStr.includes("-")) {
      const parts = rangeStr.split("-").map((p) => numOrNull(p) ?? 0);
      minD = parts[0] ?? 0;
      maxD = parts[1] ?? minD;
    }

    mapped.push({
      company_name: company,
      manufacturer_name: String(get("manufacturer name", "manufacturer", "make") ?? "").trim() || null,
      model: String(get("model") ?? "").trim() || null,
      segment: String(get("segment") ?? "").trim() || null,
      fuel_type: String(get("fuel type", "fuel") ?? "").trim() || null,
      vehicle_age: numOrNull(get("vehicle age in years", "vehicle age", "age")) ?? 0,
      min_discount: minD,
      max_discount: maxD,
      ncb: numOrNull(get("ncb")),
      city: String(get("city") ?? "").trim().toUpperCase() || null,
      is_active: true,
    });
  }

  if (mapped.length === 0) return fail("No valid discount rule rows found.");
  const db = await createClient();
  for (let i = 0; i < mapped.length; i += 200) {
    const res = await db.from("master_discount_rules").insert(mapped.slice(i, i + 200));
    if (res.error) return fail(dbMessage(res.error));
  }
  await audit(db, auth.staff.id, "discount_rule.import", "master_discount_rules", null);
  revalidatePath("/masters/discount");
  return { ok: true, imported: mapped.length, message: `Imported ${mapped.length} discount rules.` };
}

/* -------------------------------------------------------------------------- */
/* 3. Lead Workflow: Allocation, Remarks, Quote Save & Issuance Tracking      */
/* -------------------------------------------------------------------------- */

export async function bulkAllocateLeads(
  leadIds: string[],
  staffId: string,
  staffName: string,
): Promise<ActionState> {
  const auth = await authorize("masters.manage");
  if (!auth.staff) return auth.error;
  if (!leadIds.length || !staffName.trim()) return fail("Select leads and a staff member.");

  const db = await createClient();
  const res = await db
    .from("master_data")
    .update({
      allocated_staff_id: UUID.test(staffId) ? staffId : null,
      allocated_to_user: staffName.trim(),
      updated_at: new Date().toISOString(),
    })
    .in("id", leadIds);

  if (res.error) return fail(dbMessage(res.error));
  await audit(db, auth.staff.id, "leads.allocate", "master_data", null);
  revalidatePath("/allocation");
  revalidatePath("/leads");
  return done(`Allocated ${leadIds.length} lead${leadIds.length === 1 ? "" : "s"} to ${staffName}.`);
}

export async function updateLeadRemark(payload: {
  id: string;
  renewal_status: string;
  remark?: string;
  is_hot?: boolean;
  previous_claim_amount?: number | null;
  previous_ncb?: number | null;
  previous_year_premium?: number | null;
  yom?: number | null;
  alternate_mobile?: string;
  policy_no_and_code?: string;
  payment_link?: string;
}): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "masters.manage") && !can(staff, "quotes.update")) return fail(NOT_ALLOWED);
  if (!UUID.test(payload.id)) return fail("Invalid lead ID.");

  const isConverted = payload.renewal_status.toLowerCase() === "converted";
  const db = await createClient();
  const res = await db
    .from("master_data")
    .update({
      renewal_status: payload.renewal_status,
      remark: payload.remark?.trim() || null,
      is_hot: Boolean(payload.is_hot),
      previous_claim_amount: payload.previous_claim_amount ?? 0,
      previous_ncb: payload.previous_ncb ?? 0,
      previous_year_premium: payload.previous_year_premium ?? null,
      yom: payload.yom ?? null,
      alternate_mobile: payload.alternate_mobile?.trim() || null,
      policy_no_and_code: payload.policy_no_and_code?.trim() || null,
      payment_link: payload.payment_link?.trim() || null,
      ...(isConverted ? { converted_date: new Date().toISOString().slice(0, 10) } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", payload.id);

  if (res.error) return fail(dbMessage(res.error));
  await audit(db, staff.id, "lead.remark_update", "master_data", payload.id);
  revalidatePath("/leads");
  revalidatePath("/allocation");
  revalidatePath("/converted");
  return done("Lead follow-up updated.");
}

const KYC_MIME_TYPES = ["image/jpeg", "application/pdf"];
const KYC_MAX_BYTES = 10 * 1024 * 1024;
const PAYMENT_MODES = ["Cash", "Cheque", "Online"] as const;

export async function saveLeadFollowupWithKyc(
  formData: FormData,
): Promise<ActionState & { extra_data?: Record<string, unknown> }> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "masters.manage") && !can(staff, "quotes.update")) return fail(NOT_ALLOWED);

  const id = String(formData.get("id") ?? "").trim();
  if (!UUID.test(id)) return fail("Invalid lead ID.");

  const renewalStatus = String(formData.get("renewal_status") ?? "New").trim() || "New";
  const remark = String(formData.get("remark") ?? "").trim() || null;
  const isHot = String(formData.get("is_hot") ?? "false") === "true";
  const isConverted = renewalStatus.toLowerCase() === "converted";

  const paymentMode = String(formData.get("payment_mode") ?? "").trim();
  const paymentDate = String(formData.get("payment_date") ?? "").trim();

  if (isConverted) {
    if (!PAYMENT_MODES.includes(paymentMode as (typeof PAYMENT_MODES)[number])) {
      return fail("Select mode of payment (Cash, Cheque, or Online).");
    }
    if (!paymentDate) {
      return fail("Select date of payment.");
    }
  }

  const db = await createClient();
  const currentRes = await db
    .from("master_data")
    .select("id, registration_no, converted_date, extra_data")
    .eq("id", id)
    .maybeSingle();
  if (currentRes.error || !currentRes.data) return fail("Lead could not be found.");

  const currentExtra =
    currentRes.data.extra_data && typeof currentRes.data.extra_data === "object"
      ? { ...(currentRes.data.extra_data as Record<string, unknown>) }
      : {};

  if (isConverted) {
    currentExtra.payment_mode = paymentMode;
    currentExtra.payment_date = paymentDate;

    const kycEntry = formData.get("kyc_document");
    if (kycEntry instanceof File && kycEntry.size > 0) {
      const lowerName = kycEntry.name.toLowerCase();
      const validExt = lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg") || lowerName.endsWith(".pdf");
      if (!KYC_MIME_TYPES.includes(kycEntry.type) && !validExt) {
        return fail("KYC document must be a JPG or PDF file.");
      }
      if (kycEntry.size > KYC_MAX_BYTES) {
        return fail("KYC document must be 10 MB or smaller.");
      }

      const cleanReg =
        String(currentRes.data.registration_no ?? id)
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]+/g, "") || id;
      const safeName = kycEntry.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || "kyc-document";
      const storagePath = `kyc/${cleanReg}/${Date.now()}-${safeName}`;
      const contentType = kycEntry.type || (lowerName.endsWith(".pdf") ? "application/pdf" : "image/jpeg");

      const upload = await db.storage.from("DOCUMENTS").upload(storagePath, kycEntry, {
        contentType,
        upsert: false,
      });
      if (upload.error) return fail(`KYC upload failed: ${upload.error.message}`);

      currentExtra.kyc_document_path = storagePath;
      currentExtra.kyc_document_name = kycEntry.name.slice(0, 160);
      currentExtra.kyc_registration_no = cleanReg;
      currentExtra.kyc_uploaded_at = new Date().toISOString();
    }
  }

  const prevClaim = numOrNull(formData.get("previous_claim_amount")) ?? 0;
  const prevNcb = numOrNull(formData.get("previous_ncb")) ?? 0;
  const prevPremium = numOrNull(formData.get("previous_year_premium"));
  const altMobile = String(formData.get("alternate_mobile") ?? "").trim() || null;
  const paymentLink = String(formData.get("payment_link") ?? "").trim() || null;

  const res = await db
    .from("master_data")
    .update({
      renewal_status: renewalStatus,
      remark,
      is_hot: isHot,
      previous_claim_amount: prevClaim,
      previous_ncb: prevNcb,
      previous_year_premium: prevPremium,
      alternate_mobile: altMobile,
      payment_link: paymentLink,
      extra_data: currentExtra,
      ...(isConverted
        ? {
            converted_date: currentRes.data.converted_date || new Date().toISOString().slice(0, 10),
            cheque_received_date: paymentDate || null,
          }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (res.error) return fail(dbMessage(res.error));
  await audit(db, staff.id, "lead.remark_update", "master_data", id);
  revalidatePath("/leads");
  revalidatePath("/allocation");
  revalidatePath("/converted");
  return { ok: true, message: isConverted ? "Lead marked Converted and payment/KYC saved." : "Lead follow-up updated.", extra_data: currentExtra };
}

export async function getLeadKycUrl(id: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const { staff } = await getStaff();
  if (!staff) return { ok: false, error: NOT_STAFF };
  if (!UUID.test(id)) return { ok: false, error: "Invalid lead ID." };

  const db = await createClient();
  const res = await db.from("master_data").select("extra_data").eq("id", id).maybeSingle();
  if (res.error || !res.data) return { ok: false, error: "Lead not found." };

  const extra = res.data.extra_data as Record<string, unknown> | null;
  const path = typeof extra?.kyc_document_path === "string" ? extra.kyc_document_path : "";
  if (!path) return { ok: false, error: "No KYC document uploaded for this registration number." };

  const signed = await db.storage.from("DOCUMENTS").createSignedUrl(path, 300);
  if (signed.error || !signed.data?.signedUrl) {
    return { ok: false, error: signed.error?.message || "Could not open KYC document." };
  }
  return { ok: true, url: signed.data.signedUrl };
}

export async function saveLeadQuoteSnapshot(payload: {
  id: string;
  quoted_company: string;
  idv: number;
  offered_discount: number;
  ncb: number;
  addon_plan: string;
  addon_rate: number;
  gst_percent: number;
  final_premium: number;
}): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "masters.manage") && !can(staff, "quotes.update")) return fail(NOT_ALLOWED);
  if (!UUID.test(payload.id)) return fail("Invalid lead ID.");

  const db = await createClient();
  const res = await db
    .from("master_data")
    .update({
      quoted_company: payload.quoted_company,
      idv: payload.idv,
      offered_discount: payload.offered_discount,
      discount: payload.offered_discount,
      ncb: payload.ncb,
      addon_plan: payload.addon_plan || null,
      addon_rate: payload.addon_rate,
      gst_percent: payload.gst_percent,
      final_premium: payload.final_premium,
      renewal_status: "Quote Sent",
      updated_at: new Date().toISOString(),
    })
    .eq("id", payload.id);

  if (res.error) return fail(dbMessage(res.error));
  await audit(db, staff.id, "lead.quote_saved", "master_data", payload.id);
  revalidatePath(`/leads/${payload.id}/quote`);
  revalidatePath("/leads");
  return done("Quotation saved to lead.");
}

export async function updateConvertedIssuance(payload: {
  id: string;
  cheque_status: string;
  cheque_received_date?: string | null;
  policy_issuance_status: string;
  tracking_number?: string;
  policy_number?: string;
}): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "masters.manage") && !can(staff, "policies.create")) return fail(NOT_ALLOWED);
  if (!UUID.test(payload.id)) return fail("Invalid lead ID.");

  const trimmedPolicyNo = payload.policy_number?.trim() || "";
  if (payload.policy_issuance_status === "Issued" && !trimmedPolicyNo) {
    return fail("Enter a policy number to mark this lead as Issued.");
  }
  const db = await createClient();
  const res = await db
    .from("master_data")
    .update({
      cheque_status: payload.cheque_status,
      cheque_received_date: payload.cheque_received_date || null,
      policy_issuance_status: payload.policy_issuance_status,
      tracking_number: payload.tracking_number?.trim() || null,
      ...(trimmedPolicyNo ? { policy_number: trimmedPolicyNo } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", payload.id);

  if (res.error) return fail(dbMessage(res.error));
  await audit(db, staff.id, "converted.issuance_update", "master_data", payload.id);
  revalidatePath("/converted");

  if (payload.policy_issuance_status !== "Issued" || !trimmedPolicyNo) {
    return done("Issuance details updated.");
  }

  // Sync Issued converted lead -> public.users + public.policies
  const leadRes = await db.from("master_data").select("*").eq("id", payload.id).maybeSingle();
  if (leadRes.error || !leadRes.data) {
    return done("Issuance updated (could not load lead for policy sync).");
  }
  const lead = leadRes.data as Record<string, unknown>;
  const mobile = normalizeMobile(String(lead.contact_number ?? ""));
  if (!mobile) {
    return done("Issuance updated (skipped policy sync: valid 10-digit mobile number required).");
  }

  // 1. Find or create client in public.users
  let userId = (lead.linked_user_id as string | null) ?? null;
  if (!userId) {
    const foundUser = await db.from("users").select("id").eq("mobile_number", mobile).maybeSingle();
    if (foundUser.data?.id) {
      userId = foundUser.data.id as string;
    } else {
      const ownerName = String(lead.owner_name ?? "").trim() || String(lead.registration_no ?? "Customer");
      const createdUser = await db
        .from("users")
        .insert({ mobile_number: mobile, full_name: ownerName, is_advisor_client: true })
        .select("id")
        .single();
      if (createdUser.error || !createdUser.data) {
        return done(`Issuance updated (client sync failed: ${createdUser.error?.message ?? "unknown error"}).`);
      }
      userId = createdUser.data.id as string;
      await audit(db, staff.id, "client.create", "user", userId);
    }
  }

  // 2. Resolve insurer & policy type
  const insurerName = String(lead.quoted_company || lead.insurance_company_name || "Other").trim();
  const insurer = await resolveInsurer(db, insurerName);
  if ("error" in insurer) {
    return done(`Issuance updated (insurer sync failed: ${insurer.error}).`);
  }

  const vTypeStr = `${String(lead.vehicle_type ?? "")} ${String(lead.vehicle_class ?? "")}`.toLowerCase();
  const typeCode = vTypeStr.includes("2w") || vTypeStr.includes("bike") || vTypeStr.includes("two") ? "bike" : "car";
  const typeRes = await db.from("policy_types").select("id").eq("code", typeCode).maybeSingle();
  const typeId = (typeRes.data?.id as string | undefined) ?? null;
  if (!typeId) {
    return done("Issuance updated (could not resolve motor policy type).");
  }

  const startDate =
    (typeof lead.converted_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(lead.converted_date)
      ? lead.converted_date
      : null) ?? new Date().toISOString().slice(0, 10);
  const dueObj = new Date(`${startDate}T00:00:00Z`);
  dueObj.setUTCFullYear(dueObj.getUTCFullYear() + 1);
  dueObj.setUTCDate(dueObj.getUTCDate() - 1);
  const dueDate = dueObj.toISOString().slice(0, 10);

  const regNo = String(lead.registration_no ?? "").toUpperCase().replace(/\s+/g, "") || null;
  const premiumVal = Number(lead.final_premium ?? lead.previous_year_premium ?? 0);
  const idvVal = lead.idv !== null && lead.idv !== undefined ? Number(lead.idv) : null;

  const policyPayload = {
    user_id: userId,
    insurer_id: insurer.id,
    insurer_name: insurer.name,
    type_id: typeId,
    policy_number: trimmedPolicyNo,
    start_date: startDate,
    due_date: dueDate,
    premium_amount: Number.isFinite(premiumVal) ? premiumVal : 0,
    plan_type: (lead.policy_type as string | null) || null,
    holder_name: (lead.owner_name as string | null) || null,
    holder_address: (lead.permanent_address as string | null) || null,
    vehicle_reg_no: regNo,
    vehicle_category: typeCode === "bike" ? "2W" : "4W",
    vehicle_make: (lead.manufacturer_name as string | null) || null,
    vehicle_model: (lead.model as string | null) || null,
    vehicle_fuel_type: (lead.fuel_type as string | null) || null,
    vehicle_mfy: lead.yom ? String(lead.yom) : null,
    vehicle_chassis_no: (lead.chassis_no as string | null) || null,
    vehicle_engine_no: (lead.engine_no as string | null) || null,
    vehicle_cc: lead.cc ? String(lead.cc) : null,
    idv: idvVal !== null && Number.isFinite(idvVal) ? idvVal : null,
    rto_location: (lead.city as string | null) || null,
    source: "advisor_added",
  };

  let policyId = (lead.linked_policy_id as string | null) ?? null;
  if (!policyId) {
    const existingPolicy = await db
      .from("policies")
      .select("id")
      .eq("user_id", userId)
      .eq("policy_number", trimmedPolicyNo)
      .maybeSingle();
    if (existingPolicy.data?.id) policyId = existingPolicy.data.id as string;
  }

  if (policyId) {
    const upd = await db.from("policies").update(policyPayload).eq("id", policyId);
    if (upd.error) {
      return done(`Issuance updated (policy update failed: ${dbMessage(upd.error)}).`);
    }
  } else {
    const ins = await db.from("policies").insert(policyPayload).select("id").single();
    if (ins.error || !ins.data) {
      return done(`Issuance updated (policy create failed: ${ins.error ? dbMessage(ins.error) : "unknown error"}).`);
    }
    policyId = ins.data.id as string;
    await audit(db, staff.id, "policy.create", "policy", policyId);
  }

  await db
    .from("master_data")
    .update({ linked_user_id: userId, linked_policy_id: policyId, updated_at: new Date().toISOString() })
    .eq("id", payload.id);

  revalidatePath("/policies");
  revalidatePath("/clients");
  revalidatePath("/");
  return done("Issuance updated & synced to Policies.");
}
