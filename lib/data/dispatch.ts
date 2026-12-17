import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pagedRows } from "@/lib/data/helpers";
import {
  extractClaimProofPaths,
  extractDispatchPolicyDocPath,
  isPaymentProofDocType,
  type PostageDispatchRow,
  type PublicDispatchTracking,
} from "@/lib/dispatch-constants";
import { normalizeVehicleCategory } from "@/lib/vehicle-catalog";

export * from "@/lib/dispatch-constants";

type ClaimEnrichRow = {
  id: string;
  vehicle_category: string | null;
  status: string | null;
  payment_mode: string | null;
  payment_date: string | null;
  payment_amount: number | string | null;
  document_path: string | null;
  document_type: string | null;
  remarks: string | null;
};

type PolicyDocEnrichRow = {
  policy_id: string;
  file_path: string;
  document_type: string | null;
  created_at: string;
};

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

    const claimIds = Array.from(new Set(rows.map((r) => r.claim_id).filter((id): id is string => Boolean(id))));
    const policyIds = Array.from(new Set(rows.map((r) => r.policy_id).filter((id): id is string => Boolean(id))));

    const claimMap = new Map<string, ClaimEnrichRow>();
    const policyCatMap = new Map<string, string | null>();
    const policyDocMap = new Map<string, PolicyDocEnrichRow>();

    // Use admin client when available to read policy_documents/claims cleanly inside authorized staff page
    const reader = createAdminClient() ?? db;

    const tasks: Promise<void>[] = [];
    for (let i = 0; i < claimIds.length; i += 200) {
      const chunk = claimIds.slice(i, i + 200);
      tasks.push(
        Promise.resolve(
          reader
            .from("claims")
            .select(
              "id, vehicle_category, status, payment_mode, payment_date, payment_amount, document_path, document_type, remarks",
            )
            .in("id", chunk),
        ).then((res) => {
          for (const c of (res.data ?? []) as ClaimEnrichRow[]) {
            claimMap.set(c.id, c);
          }
        }),
      );
    }

    for (let i = 0; i < policyIds.length; i += 200) {
      const chunk = policyIds.slice(i, i + 200);
      tasks.push(
        Promise.resolve(reader.from("policies").select("id, vehicle_category").in("id", chunk)).then((res) => {
          for (const p of (res.data ?? []) as { id: string; vehicle_category: string | null }[]) {
            policyCatMap.set(p.id, p.vehicle_category);
          }
        }),
      );
      tasks.push(
        Promise.resolve(
          reader
            .from("policy_documents")
            .select("policy_id, file_path, document_type, created_at")
            .in("policy_id", chunk)
            .order("created_at", { ascending: false }),
        ).then((res) => {
          for (const d of (res.data ?? []) as PolicyDocEnrichRow[]) {
            if (!policyDocMap.has(d.policy_id) && !isPaymentProofDocType(d.document_type)) {
              policyDocMap.set(d.policy_id, d);
            }
          }
        }),
      );
    }

    if (tasks.length > 0) await Promise.all(tasks);

    const enriched: PostageDispatchRow[] = rows.map((r) => {
      const claim = r.claim_id ? claimMap.get(r.claim_id) : undefined;
      const proofPaths = extractClaimProofPaths(claim?.remarks, claim?.document_path, claim?.document_type);
      const claimHasPolicyDoc = Boolean(claim?.document_path && !isPaymentProofDocType(claim.document_type));
      const fallbackPolicyDoc = r.policy_id ? policyDocMap.get(r.policy_id) : undefined;
      const dispatchDoc = extractDispatchPolicyDocPath(r.remarks);

      const resolvedDocPath = claimHasPolicyDoc
        ? claim!.document_path!
        : fallbackPolicyDoc?.file_path ?? dispatchDoc ?? null;

      const resolvedCategory =
        normalizeVehicleCategory(claim?.vehicle_category) ??
        normalizeVehicleCategory(r.policy_id ? policyCatMap.get(r.policy_id) : null) ??
        normalizeVehicleCategory(r.vehicle_label);

      return {
        ...r,
        vehicle_category: resolvedCategory,
        claim_status: claim?.status ?? null,
        payment_mode: claim?.payment_mode ?? null,
        payment_date: claim?.payment_date ?? null,
        payment_amount:
          claim?.payment_amount !== null && claim?.payment_amount !== undefined
            ? Number(claim.payment_amount)
            : null,
        claim_document_path: claim?.document_path ?? null,
        claim_document_type: claimHasPolicyDoc
          ? claim?.document_type ?? "Policy copy"
          : fallbackPolicyDoc?.document_type ?? claim?.document_type ?? null,
        has_policy_doc: Boolean(resolvedDocPath),
        policy_doc_path: resolvedDocPath,
        payment_proof_paths: proofPaths,
      };
    });

    return { rows: enriched, missingTable: false };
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
