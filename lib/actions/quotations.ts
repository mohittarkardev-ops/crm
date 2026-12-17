"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/module-types";
import { audit, dbMessage, done, fail, NOT_ALLOWED, NOT_STAFF } from "@/lib/actions/shared";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveUnifiedQuotationInput = {
  id?: string | null;
  quote_request_id?: string | null;
  lead_id?: string | null;
  user_id?: string | null;
  policy_id?: string | null;
  customer_name?: string | null;
  customer_mobile?: string | null;
  customer_address?: string | null;
  registration_no?: string | null;
  manufacturer_name?: string | null;
  model?: string | null;
  variant?: string | null;
  fuel_type?: string | null;
  policy_type: string;
  addon_plan?: string | null;
  due_date?: string | null;
  company_name: string;
  company_logo_url?: string | null;
  company_bg_color?: string | null;
  company_text_color?: string | null;
  idv: number;
  cng_idv: number;
  tariff_rate: number;
  basic_od_premium: number;
  cng_kit_od: number;
  discount_percent: number;
  discount_amount: number;
  gross_od_premium: number;
  ncb_percent: number;
  ncb_amount: number;
  final_od_premium: number;
  addon_rate_percent: number;
  addon_premium: number;
  fixed_benefit: number;
  tp_and_accessories_total: number;
  subtotal_before_gst: number;
  gst_percent: number;
  gst_amount: number;
  final_payable_premium: number;
  coverages: string[];
  notes?: string | null;
};

export async function saveUnifiedQuotation(
  input: SaveUnifiedQuotationInput,
): Promise<ActionState & { quotationId?: string; quoteNumber?: string; version?: number }> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "quotes.update") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }

  if (!input.company_name.trim()) {
    return fail("Please select an insurance company.");
  }
  const numFields = [
    input.idv,
    input.cng_idv,
    input.tariff_rate,
    input.basic_od_premium,
    input.cng_kit_od,
    input.discount_amount,
    input.gross_od_premium,
    input.ncb_amount,
    input.final_od_premium,
    input.addon_rate_percent,
    input.addon_premium,
    input.fixed_benefit,
    input.tp_and_accessories_total,
    input.subtotal_before_gst,
    input.gst_amount,
    input.final_payable_premium,
  ];
  if (numFields.some((n) => !Number.isFinite(Number(n)) || Number(n) < 0)) {
    return fail("Quotation amounts cannot be negative or invalid.");
  }
  if (
    input.discount_percent < 0 ||
    input.discount_percent > 100 ||
    input.ncb_percent < 0 ||
    input.ncb_percent > 100 ||
    input.gst_percent < 0 ||
    input.gst_percent > 100
  ) {
    return fail("Discount, NCB, and GST percentages must be between 0 and 100.");
  }

  const db = await createClient();
  const nowIso = new Date().toISOString();

  const payload = {
    quote_request_id: input.quote_request_id && UUID.test(input.quote_request_id) ? input.quote_request_id : null,
    lead_id: input.lead_id && UUID.test(input.lead_id) ? input.lead_id : null,
    user_id: input.user_id && UUID.test(input.user_id) ? input.user_id : null,
    policy_id: input.policy_id && UUID.test(input.policy_id) ? input.policy_id : null,
    created_by_staff_id: staff.id,
    customer_name: input.customer_name?.trim() || null,
    customer_mobile: input.customer_mobile?.trim() || null,
    customer_address: input.customer_address?.trim() || null,
    registration_no: input.registration_no?.trim().toUpperCase() || null,
    manufacturer_name: input.manufacturer_name?.trim() || null,
    model: input.model?.trim() || null,
    variant: input.variant?.trim() || null,
    fuel_type: input.fuel_type?.trim() || null,
    policy_type: input.policy_type || "SAOD",
    addon_plan: input.addon_plan?.trim() || null,
    due_date: input.due_date || null,
    company_name: input.company_name.trim(),
    company_logo_url: input.company_logo_url?.trim() || null,
    company_bg_color: input.company_bg_color?.trim() || null,
    company_text_color: input.company_text_color?.trim() || null,
    idv: input.idv,
    cng_idv: input.cng_idv,
    tariff_rate: input.tariff_rate,
    basic_od_premium: input.basic_od_premium,
    cng_kit_od: input.cng_kit_od,
    discount_percent: input.discount_percent,
    discount_amount: input.discount_amount,
    gross_od_premium: input.gross_od_premium,
    ncb_percent: input.ncb_percent,
    ncb_amount: input.ncb_amount,
    final_od_premium: input.final_od_premium,
    addon_rate_percent: input.addon_rate_percent,
    addon_premium: input.addon_premium,
    fixed_benefit: input.fixed_benefit,
    tp_and_accessories_total: input.tp_and_accessories_total,
    subtotal_before_gst: input.subtotal_before_gst,
    gst_percent: input.gst_percent,
    gst_amount: input.gst_amount,
    final_payable_premium: input.final_payable_premium,
    coverages: input.coverages ?? [],
    notes: input.notes?.trim() || null,
    updated_at: nowIso,
  };

  let quotationId = input.id && UUID.test(input.id) ? input.id : null;
  let quoteNumber = "";
  let version = 1;

  if (quotationId) {
    const existing = await db
      .from("quotations")
      .select("quote_number, version")
      .eq("id", quotationId)
      .maybeSingle();
    if (existing.error) return fail(dbMessage(existing.error));

    version = Number(existing.data?.version ?? 1) + 1;
    quoteNumber = (existing.data?.quote_number as string) || `QT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const upd = await db
      .from("quotations")
      .update({
        ...payload,
        version,
        status: "revised",
      })
      .eq("id", quotationId)
      .select("id, quote_number, version")
      .single();

    if (upd.error) return fail(dbMessage(upd.error));
    quotationId = upd.data.id as string;
    quoteNumber = upd.data.quote_number as string;
    version = Number(upd.data.version);
    await audit(db, staff.id, "quotation.revised", "quotation", quotationId);
  } else {
    const year = new Date().getFullYear();
    let created: { id: string; quote_number: string; version: number } | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const candidateNo = `QT-${year}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      const ins = await db
        .from("quotations")
        .insert({
          ...payload,
          quote_number: candidateNo,
          version: 1,
          status: "sent",
        })
        .select("id, quote_number, version")
        .single();

      if (!ins.error && ins.data) {
        created = ins.data as { id: string; quote_number: string; version: number };
        break;
      }
      if (ins.error?.code !== "23505" || attempt === 2) {
        return fail(ins.error ? dbMessage(ins.error) : "Could not create quotation.");
      }
    }
    if (!created) return fail("Could not generate a unique quote number.");
    quotationId = created.id;
    quoteNumber = created.quote_number;
    version = Number(created.version);
    await audit(db, staff.id, "quotation.created", "quotation", quotationId);
  }

  // Sync Quote Request status -> 'completed' so customer app immediately shows Quote Ready + live quotation
  if (payload.quote_request_id) {
    await db
      .from("quote_requests")
      .update({ status: "completed" })
      .eq("id", payload.quote_request_id);
    await audit(db, staff.id, "quote.completed", "quote_request", payload.quote_request_id);
    revalidatePath(`/quotes/${payload.quote_request_id}`);
    revalidatePath("/quotes");
  }

  // Sync Lead (master_data) snapshot if linked
  if (payload.lead_id) {
    const curLead = await db.from("master_data").select("renewal_status").eq("id", payload.lead_id).maybeSingle();
    const curStatus = String(curLead.data?.renewal_status ?? "New").trim();
    const nextStatus =
      curStatus.toLowerCase() === "new" || curStatus.toLowerCase() === "quote sent" || !curStatus
        ? "Interested"
        : curStatus;
    await db
      .from("master_data")
      .update({
        quoted_company: payload.company_name,
        idv: payload.idv,
        offered_discount: payload.discount_percent,
        discount: payload.discount_percent,
        ncb: payload.ncb_percent,
        addon_plan: payload.addon_plan,
        addon_rate: payload.addon_rate_percent,
        gst_percent: payload.gst_percent,
        final_premium: payload.final_payable_premium,
        renewal_status: nextStatus,
        updated_at: nowIso,
      })
      .eq("id", payload.lead_id);
    revalidatePath(`/leads/${payload.lead_id}/quote`);
    revalidatePath("/leads");
  }

  revalidatePath("/quotes");
  revalidatePath("/quotes/generator");

  return {
    ok: true,
    quotationId,
    quoteNumber,
    version,
    message:
      version > 1
        ? `Quotation ${quoteNumber} (v${version}) updated and synced live.`
        : `Quotation ${quoteNumber} saved and synced live.`,
  };
}

export async function deleteQuotation(id: string): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "quotes.update") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }
  if (!UUID.test(id)) return fail("Invalid quotation ID.");

  const db = await createClient();
  const res = await db.from("quotations").delete().eq("id", id);
  if (res.error) return fail(dbMessage(res.error));

  await audit(db, staff.id, "quotation.deleted", "quotation", id);
  revalidatePath("/quotes");
  return done("Quotation deleted.");
}
