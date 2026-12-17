import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pagedRows } from "@/lib/data/helpers";

export type DispatchStatus =
  | "pending_print"
  | "printed"
  | "packed"
  | "dispatched"
  | "in_transit"
  | "delivered"
  | "returned";

export type DispatchHistoryEntry = {
  status: DispatchStatus | string;
  label: string;
  note?: string | null;
  timestamp: string;
  actor?: string | null;
};

export type PostageDispatchRow = {
  id: string;
  tracking_code: string;
  claim_id: string | null;
  policy_id: string | null;
  user_id: string | null;
  registration_no: string;
  policy_number: string | null;
  insurer_name: string | null;
  vehicle_label: string | null;
  recipient_name: string;
  recipient_mobile: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_pincode: string | null;
  address_confirmed: boolean;
  service_type: string;
  consignment_no: string | null;
  dispatch_status: DispatchStatus;
  printed_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  status_history: DispatchHistoryEntry[];
  remarks: string | null;
  claimed_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicDispatchTracking = {
  tracking_code: string;
  registration_no: string;
  policy_number: string | null;
  insurer_name: string | null;
  vehicle_label: string | null;
  recipient_name: string;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_pincode: string | null;
  service_type: string;
  consignment_no: string | null;
  dispatch_status: DispatchStatus;
  printed_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  status_history: DispatchHistoryEntry[];
  updated_at: string;
};

export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, string> = {
  pending_print: "Pending Print",
  printed: "Printed",
  packed: "Packed",
  dispatched: "Dispatched",
  in_transit: "In Transit",
  delivered: "Delivered",
  returned: "Returned / RTO",
};

export const INDIA_POST_SERVICES = [
  "India Post - Speed Post",
  "India Post - Registered Post",
  "Courier",
  "Hand Delivery",
] as const;

export async function getPostageDispatches(): Promise<{
  rows: PostageDispatchRow[];
  missingTable: boolean;
}> {
  const db = await createClient();
  try {
    const rows = await pagedRows<PostageDispatchRow>(
      (from, to) =>
        db
          .from("postage_dispatches")
          .select("*")
          .order("created_at", { ascending: false })
          .range(from, to),
      "Postage dispatches",
    );
    return { rows, missingTable: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("42P01") || msg.includes("PGRST205")) {
      return { rows: [], missingTable: true };
    }
    throw err;
  }
}

export async function getPublicDispatchByCode(code: string): Promise<{
  item: PublicDispatchTracking | null;
  missingTable: boolean;
}> {
  const clean = code.trim().toUpperCase();
  if (!clean) return { item: null, missingTable: false };

  const db = createAdminClient();
  if (!db) return { item: null, missingTable: false };
  const { data, error } = await db
    .from("postage_dispatches")
    .select(
      "tracking_code, registration_no, policy_number, insurer_name, vehicle_label, recipient_name, shipping_city, shipping_state, shipping_pincode, service_type, consignment_no, dispatch_status, printed_at, dispatched_at, delivered_at, status_history, updated_at",
    )
    .or(`tracking_code.eq.${clean},consignment_no.eq.${clean}`)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205" || error.message.includes("does not exist")) {
      return { item: null, missingTable: true };
    }
    return { item: null, missingTable: false };
  }

  return { item: (data as PublicDispatchTracking | null) ?? null, missingTable: false };
}
