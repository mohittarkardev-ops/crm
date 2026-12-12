import { pagedRows } from "@/lib/data/helpers";
import { createClient } from "@/lib/supabase/server";

export type QuotationRow = {
  id: string;
  quote_number: string;
  version: number;
  status: string;
  quote_request_id: string | null;
  lead_id: string | null;
  user_id: string | null;
  policy_id: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  customer_address: string | null;
  registration_no: string | null;
  manufacturer_name: string | null;
  model: string | null;
  variant: string | null;
  fuel_type: string | null;
  policy_type: string;
  addon_plan: string | null;
  due_date: string | null;
  company_name: string;
  company_logo_url: string | null;
  company_bg_color: string | null;
  company_text_color: string | null;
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
  notes: string | null;
  created_at: string;
  updated_at: string;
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

export async function getQuotationForQuoteRequest(
  quoteRequestId: string,
): Promise<{ quotation: QuotationRow | null; missingTable: boolean }> {
  const db = await createClient();
  const { data, error } = await db
    .from("quotations")
    .select("*")
    .eq("quote_request_id", quoteRequestId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (isMissingTable(error)) return { quotation: null, missingTable: true };
  if (error || !data) return { quotation: null, missingTable: false };
  return { quotation: data as QuotationRow, missingTable: false };
}

export async function getQuotationForLead(
  leadId: string,
): Promise<{ quotation: QuotationRow | null; missingTable: boolean }> {
  const db = await createClient();
  const { data, error } = await db
    .from("quotations")
    .select("*")
    .eq("lead_id", leadId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (isMissingTable(error)) return { quotation: null, missingTable: true };
  if (error || !data) return { quotation: null, missingTable: false };
  return { quotation: data as QuotationRow, missingTable: false };
}

export async function getQuotationById(
  id: string,
): Promise<{ quotation: QuotationRow | null; missingTable: boolean }> {
  const db = await createClient();
  const { data, error } = await db
    .from("quotations")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (isMissingTable(error)) return { quotation: null, missingTable: true };
  if (error || !data) return { quotation: null, missingTable: false };
  return { quotation: data as QuotationRow, missingTable: false };
}

export async function getAllQuotations(): Promise<{ rows: QuotationRow[]; missingTable: boolean }> {
  const db = await createClient();
  const probe = await db.from("quotations").select("id").limit(1);
  if (isMissingTable(probe.error)) return { rows: [], missingTable: true };
  if (probe.error) throw new Error(`Quotations: ${probe.error.message}`);

  const rows = await pagedRows<QuotationRow>(
    (from, to) =>
      db
        .from("quotations")
        .select("*")
        .order("updated_at", { ascending: false })
        .range(from, to),
    "Quotations",
  );
  return { rows, missingTable: false };
}

export type QuoteRequestSeedContext = {
  quoteRequestId: string;
  userId: string | null;
  policyId: string | null;
  customerName: string | null;
  customerMobile: string | null;
  customerAddress: string | null;
  registrationNo: string | null;
  manufacturerName: string | null;
  model: string | null;
  fuelType: string | null;
  companyName: string | null;
  idv: number | null;
  dueDate: string | null;
  notes: string | null;
};

export async function getQuoteRequestContext(quoteRequestId: string): Promise<QuoteRequestSeedContext | null> {
  const db = await createClient();
  const { data, error } = await db
    .from("quote_requests")
    .select(
      "id, user_id, policy_id, notes, users(id, full_name, mobile_number), policies(*, insurers(name))",
    )
    .eq("id", quoteRequestId)
    .maybeSingle();

  if (error || !data) return null;

  const u = Array.isArray(data.users) ? data.users[0] : data.users;
  const p = (Array.isArray(data.policies) ? data.policies[0] : data.policies) as Record<string, unknown> | null;
  const ins = p && (Array.isArray(p.insurers) ? p.insurers[0] : p.insurers);

  return {
    quoteRequestId: data.id as string,
    userId: (data.user_id as string | null) ?? null,
    policyId: (data.policy_id as string | null) ?? null,
    customerName: (u as { full_name?: string | null } | null)?.full_name ?? null,
    customerMobile: (u as { mobile_number?: string | null } | null)?.mobile_number ?? null,
    customerAddress: (p?.permanent_address as string | null) ?? (p?.holder_address as string | null) ?? null,
    registrationNo: (p?.vehicle_reg_no as string | null) ?? null,
    manufacturerName: (p?.vehicle_make as string | null) ?? null,
    model: (p?.vehicle_model as string | null) ?? null,
    fuelType: (p?.vehicle_fuel as string | null) ?? (p?.fuel_type as string | null) ?? null,
    companyName:
      (ins as { name?: string | null } | null)?.name ??
      (p?.insurer_name as string | null) ??
      null,
    idv: p && p.idv !== null && p.idv !== undefined ? Number(p.idv) : null,
    dueDate: (p?.due_date as string | null) ?? null,
    notes: (data.notes as string | null) ?? null,
  };
}
