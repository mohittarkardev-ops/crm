import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pagedRows } from "@/lib/data/helpers";
import type { PostageDispatchRow, PublicDispatchTracking } from "@/lib/dispatch-constants";

export * from "@/lib/dispatch-constants";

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
