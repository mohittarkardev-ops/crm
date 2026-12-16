import { createClient } from "@/lib/supabase/server";
import { pagedRows } from "@/lib/data/helpers";
import type { AddonRateRule, DiscountRule } from "@/lib/quote-calculator";
import type { MasterDataRow } from "@/lib/data/masters";

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("does not exist")) ||
    Boolean(error.message?.includes("schema cache"))
  );
}

export async function getAddonRateRules(): Promise<{ rows: AddonRateRule[]; missingTable: boolean }> {
  const db = await createClient();
  const probe = await db.from("master_addon_rates").select("id").limit(1);
  if (isMissingTable(probe.error)) return { rows: [], missingTable: true };

  try {
    const records = await pagedRows<AddonRateRule>(
      (from, to) =>
        db
          .from("master_addon_rates")
          .select("*")
          .order("company_name", { ascending: true })
          .order("addon_plan", { ascending: true })
          .order("vehicle_age", { ascending: true })
          .range(from, to),
      "AddOn rate rules",
    );

    return {
      rows: records.map((r) => ({
        ...r,
        vehicle_age: Number(r.vehicle_age ?? 0),
        rate: Number(r.rate ?? 0),
        ncb: r.ncb === null || r.ncb === undefined ? null : Number(r.ncb),
        is_active: Boolean(r.is_active),
      })),
      missingTable: false,
    };
  } catch (err) {
    if (err instanceof Error && (err.message.includes("schema cache") || err.message.includes("does not exist"))) {
      return { rows: [], missingTable: true };
    }
    throw err;
  }
}

export async function getDiscountRules(): Promise<{ rows: DiscountRule[]; missingTable: boolean }> {
  const db = await createClient();
  const probe = await db.from("master_discount_rules").select("id").limit(1);
  if (isMissingTable(probe.error)) return { rows: [], missingTable: true };

  try {
    const records = await pagedRows<DiscountRule>(
      (from, to) =>
        db
          .from("master_discount_rules")
          .select("*")
          .order("company_name", { ascending: true })
          .order("vehicle_age", { ascending: true })
          .range(from, to),
      "Discount rules",
    );

    return {
      rows: records.map((r) => ({
        ...r,
        vehicle_age: Number(r.vehicle_age ?? 0),
        min_discount: Number(r.min_discount ?? 0),
        max_discount: Number(r.max_discount ?? 0),
        ncb: r.ncb === null || r.ncb === undefined ? null : Number(r.ncb),
        is_active: Boolean(r.is_active),
      })),
      missingTable: false,
    };
  } catch (err) {
    if (err instanceof Error && (err.message.includes("schema cache") || err.message.includes("does not exist"))) {
      return { rows: [], missingTable: true };
    }
    throw err;
  }
}

export type RemarkHistoryEntry = {
  text: string;
  created_at: string;
  staff_name?: string | null;
  status?: string | null;
  next_followup_at?: string | null;
};

export type ExtendedMasterDataRow = MasterDataRow & {
  remark?: string | null;
  segment?: string | null;
  gst_percent?: number | null;
  offered_discount?: number | null;
  quoted_company?: string | null;
  final_premium?: number | null;
  cheque_status?: string | null;
  cheque_received_date?: string | null;
  policy_issuance_status?: string | null;
  converted_date?: string | null;
  policy_document_url?: string | null;
  tracking_number?: string | null;
  linked_user_id?: string | null;
  linked_policy_id?: string | null;
  extra_data?: Record<string, unknown> | null;
  updated_at?: string | null;
};

export async function getLeadById(id: string): Promise<ExtendedMasterDataRow | null> {
  const db = await createClient();
  const { data, error } = await db.from("master_data").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return data as ExtendedMasterDataRow;
}

export async function getActiveStaffList(): Promise<{ id: string; name: string }[]> {
  const db = await createClient();
  const { data } = await db
    .from("staff_users")
    .select("id, full_name")
    .eq("is_active", true)
    .order("full_name", { ascending: true });
  return (data ?? []).map((s) => ({ id: s.id as string, name: s.full_name as string }));
}
