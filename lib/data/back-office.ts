import {
  extractClaimProofPaths,
  isPaymentProofDocType,
  type BackOfficeClaimRow,
} from "@/lib/back-office-constants";
import type { DispatchStatus } from "@/lib/dispatch-constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeVehicleCategory, type VehicleCategory } from "@/lib/vehicle-catalog";

type ClaimDbRow = {
  id: string;
  vehicle_reg_no: string;
  employee_name: string;
  payment_date: string | null;
  payment_mode: string | null;
  payment_amount: number | string | null;
  remarks: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  vehicle_category: string | null;
  policy_id: string | null;
  status: string;
  created_at: string;
  document_path: string | null;
  document_type: string | null;
  policy_number: string | null;
  insurer_name: string | null;
  vehicle_make: string | null;
  vehicle_model: string | null;
};

type PolicyMini = {
  id: string;
  vehicle_category: string | null;
  vehicle_make: string | null;
  vehicle_model: string | null;
  policy_number: string | null;
  insurer_name: string | null;
  holder_name: string | null;
  owner_name: string | null;
  holder_mobile: string | null;
};

type DispatchMini = {
  id: string;
  claim_id: string;
  tracking_code: string;
  dispatch_status: DispatchStatus;
};

export async function getBackOfficeQueue(
  allowedCategories: VehicleCategory[],
): Promise<{ rows: BackOfficeClaimRow[] }> {
  if (allowedCategories.length === 0) return { rows: [] };

  const db = await createClient();
  const reader = createAdminClient() ?? db;

  const claimsRes = await reader
    .from("claims")
    .select(
      "id, vehicle_reg_no, employee_name, payment_date, payment_mode, payment_amount, remarks, customer_name, customer_mobile, vehicle_category, policy_id, status, created_at, document_path, document_type, policy_number, insurer_name, vehicle_make, vehicle_model",
    )
    .order("created_at", { ascending: false })
    .limit(2000);

  if (claimsRes.error) {
    throw new Error(`Back Office claims query failed: ${claimsRes.error.message}`);
  }

  const claims = (claimsRes.data ?? []) as ClaimDbRow[];
  if (claims.length === 0) return { rows: [] };

  const claimIds = claims.map((c) => c.id);
  const policyIds = Array.from(
    new Set(claims.map((c) => c.policy_id).filter((id): id is string => Boolean(id))),
  );
  const regsNeedingCat = Array.from(
    new Set(
      claims
        .filter((c) => !normalizeVehicleCategory(c.vehicle_category))
        .map((c) => c.vehicle_reg_no)
        .filter(Boolean),
    ),
  );

  const policyMap = new Map<string, PolicyMini>();
  const dispatchMap = new Map<string, DispatchMini>();
  const masterCcMap = new Map<string, number | null>();

  const tasks: Promise<void>[] = [];

  for (let i = 0; i < claimIds.length; i += 200) {
    const chunk = claimIds.slice(i, i + 200);
    tasks.push(
      Promise.resolve(
        reader
          .from("postage_dispatches")
          .select("id, claim_id, tracking_code, dispatch_status")
          .in("claim_id", chunk),
      ).then((res) => {
        if (res.error) return; // Safe if migration 0030 not yet applied
        for (const d of (res.data ?? []) as DispatchMini[]) {
          if (d.claim_id) dispatchMap.set(d.claim_id, d);
        }
      }),
    );
  }

  for (let i = 0; i < policyIds.length; i += 200) {
    const chunk = policyIds.slice(i, i + 200);
    tasks.push(
      Promise.resolve(
        reader
          .from("policies")
          .select("id, vehicle_category, vehicle_make, vehicle_model, policy_number, insurer_name, holder_name, owner_name, holder_mobile")
          .in("id", chunk),
      ).then((res) => {
        if (res.error) return;
        for (const p of (res.data ?? []) as PolicyMini[]) {
          policyMap.set(p.id, p);
        }
      }),
    );
  }

  for (let i = 0; i < regsNeedingCat.length; i += 200) {
    const chunk = regsNeedingCat.slice(i, i + 200);
    tasks.push(
      Promise.resolve(
        reader.from("master_data").select("registration_no, cubic_capacity").in("registration_no", chunk),
      ).then((res) => {
        if (res.error) return;
        for (const m of (res.data ?? []) as { registration_no: string; cubic_capacity: number | null }[]) {
          masterCcMap.set(m.registration_no, m.cubic_capacity);
        }
      }),
    );
  }

  await Promise.all(tasks);

  const allowedSet = new Set<VehicleCategory>(allowedCategories);
  const allThreeAllowed =
    allowedSet.has("2W") && allowedSet.has("4W") && allowedSet.has("CW");

  const out: BackOfficeClaimRow[] = [];

  for (const c of claims) {
    const pol = c.policy_id ? policyMap.get(c.policy_id) : undefined;
    let cat =
      normalizeVehicleCategory(c.vehicle_category) ??
      normalizeVehicleCategory(pol?.vehicle_category);
    if (!cat) {
      const cc = masterCcMap.get(c.vehicle_reg_no);
      if (typeof cc === "number" && cc > 0) {
        cat = cc > 500 ? "4W" : "2W";
      }
    }

    // Strict RBAC category scope check
    if (cat) {
      if (!allowedSet.has(cat)) continue;
    } else if (!allThreeAllowed) {
      continue;
    }

    const disp = dispatchMap.get(c.id);
    const hasPolicyDoc = Boolean(c.document_path && !isPaymentProofDocType(c.document_type));
    const proofs = extractClaimProofPaths(c.remarks, c.document_path, c.document_type);
    const statusNorm = (c.status || "pending").toLowerCase();
    const paymentStatus: "pending" | "approved" | "rejected" =
      statusNorm === "approved" ? "approved" : statusNorm === "rejected" ? "rejected" : "pending";

    out.push({
      claim_id: c.id,
      claim_ref: `CLM-${c.id.slice(0, 8).toUpperCase()}`,
      vehicle_reg_no: c.vehicle_reg_no,
      vehicle_category: cat,
      vehicle_make: c.vehicle_make ?? pol?.vehicle_make ?? null,
      vehicle_model: c.vehicle_model ?? pol?.vehicle_model ?? null,
      policy_id: c.policy_id,
      policy_number: c.policy_number ?? pol?.policy_number ?? null,
      insurer_name: c.insurer_name ?? pol?.insurer_name ?? null,
      customer_name: c.customer_name ?? pol?.holder_name ?? pol?.owner_name ?? null,
      customer_mobile: c.customer_mobile ?? pol?.holder_mobile ?? null,
      employee_name: c.employee_name,
      payment_status: paymentStatus,
      payment_mode: c.payment_mode,
      payment_date: c.payment_date,
      payment_amount:
        c.payment_amount !== null && c.payment_amount !== undefined
          ? Number(c.payment_amount)
          : null,
      document_path: c.document_path,
      document_type: c.document_type,
      has_policy_doc: hasPolicyDoc,
      payment_proof_paths: proofs,
      dispatch_id: disp?.id ?? null,
      dispatch_tracking_code: disp?.tracking_code ?? null,
      dispatch_status: disp?.dispatch_status ?? null,
      created_at: c.created_at,
    });
  }

  return { rows: out };
}
