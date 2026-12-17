import type { DispatchStatus } from "@/lib/dispatch-constants";
import type { VehicleCategory } from "@/lib/vehicle-catalog";

export type BackOfficeClaimRow = {
  claim_id: string;
  claim_ref: string;
  vehicle_reg_no: string;
  vehicle_category: VehicleCategory | null;
  vehicle_make: string | null;
  vehicle_model: string | null;
  policy_id: string | null;
  policy_number: string | null;
  insurer_name: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  employee_name: string;
  payment_status: "pending" | "approved" | "rejected";
  payment_mode: string | null;
  payment_date: string | null;
  payment_amount: number | null;
  document_path: string | null;
  document_type: string | null;
  has_policy_doc: boolean;
  payment_proof_paths: { label: string; path: string }[];
  dispatch_id: string | null;
  dispatch_tracking_code: string | null;
  dispatch_status: DispatchStatus | null;
  created_at: string;
};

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
