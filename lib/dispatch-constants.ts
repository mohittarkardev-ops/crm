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
  // Enriched fields joined from linked claims / policies / policy_documents for Back Office
  vehicle_category?: "2W" | "4W" | "CW" | null;
  claim_status?: string | null;
  payment_mode?: string | null;
  payment_date?: string | null;
  payment_amount?: number | null;
  claim_document_path?: string | null;
  claim_document_type?: string | null;
  has_policy_doc?: boolean;
  policy_doc_path?: string | null;
  payment_proof_paths?: { label: string; path: string }[];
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

export const CUSTOMER_STAGE_LABELS: Record<DispatchStatus, string> = {
  pending_print: "Order Confirmed & Preparing",
  printed: "Policy Documents Printed",
  packed: "Packed & Ready for Dispatch",
  dispatched: "Dispatched",
  in_transit: "In Transit",
  delivered: "Delivered",
  returned: "Returned / Delivery Attempted",
};

export const DISPATCH_STAGE_ORDER: Record<DispatchStatus, number> = {
  pending_print: 0,
  printed: 1,
  packed: 2,
  dispatched: 3,
  in_transit: 4,
  delivered: 5,
  returned: 6,
};

/**
 * Returns valid statuses a dispatch record can transition to (forward-only progression,
 * plus Returned/RTO from dispatched/in_transit, and Re-dispatch from returned).
 */
export function getAllowedNextStatuses(current: DispatchStatus): DispatchStatus[] {
  if (current === "returned") {
    return ["returned", "dispatched", "in_transit", "delivered"];
  }
  if (current === "delivered") {
    return ["delivered"];
  }
  const curRank = DISPATCH_STAGE_ORDER[current] ?? 0;
  const forward = (["pending_print", "printed", "packed", "dispatched", "in_transit", "delivered"] as DispatchStatus[]).filter(
    (s) => DISPATCH_STAGE_ORDER[s] >= curRank,
  );
  if (current === "dispatched" || current === "in_transit") {
    forward.push("returned");
  }
  return forward;
}

export function isValidStatusTransition(from: DispatchStatus, to: DispatchStatus): boolean {
  return getAllowedNextStatuses(from).includes(to);
}

export const INDIA_POST_SERVICES = [
  "India Post - Speed Post",
  "India Post - Registered Post",
  "Courier",
  "Hand Delivery",
] as const;

export function isPaymentProofDocType(docType?: string | null): boolean {
  return Boolean(docType && /(proof|cheque front|cheque back)/i.test(docType));
}

export function extractClaimProofPaths(
  remarks?: string | null,
  fallbackPath?: string | null,
  fallbackType?: string | null,
): { label: string; path: string }[] {
  const out: { label: string; path: string }[] = [];
  if (remarks) {
    for (const m of remarks.matchAll(/\[([^\]]+)\]/g)) {
      for (const p of m[1].split("|")) {
        const idx = p.indexOf(":");
        if (idx === -1) continue;
        const label = p.slice(0, idx).trim();
        const path = p.slice(idx + 1).trim();
        if (path.startsWith("claims/") && /(proof|cheque)/i.test(label)) {
          out.push({ label, path });
        }
      }
    }
  }
  if (out.length === 0 && fallbackPath && isPaymentProofDocType(fallbackType)) {
    out.push({ label: fallbackType || "Payment Proof", path: fallbackPath });
  }
  return out;
}

export function extractDispatchPolicyDocPath(remarks?: string | null): string | null {
  if (!remarks) return null;
  const m = remarks.match(/\[Policy Doc:\s*([^\]|]+)\]/i);
  return m?.[1]?.trim() || null;
}
