"use server";

import { revalidatePath } from "next/cache";
import { audit, checkFile, dbMessage, done, fail, NOT_ALLOWED, NOT_STAFF, storeDocument } from "@/lib/actions/shared";
import { getStaff } from "@/lib/auth";
import { isPaymentProofDocType } from "@/lib/back-office-constants";
import type { DispatchHistoryEntry, DispatchStatus } from "@/lib/dispatch-constants";
import type { ActionState } from "@/lib/module-types";
import { can } from "@/lib/rbac/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeVehicleCategory } from "@/lib/vehicle-catalog";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function canAccessCategory(staff: NonNullable<Awaited<ReturnType<typeof getStaff>>["staff"]>, cat: string | null): boolean {
  const norm = normalizeVehicleCategory(cat);
  if (norm === "2W") return can(staff, "backoffice.view_2w");
  if (norm === "4W") return can(staff, "backoffice.view_4w");
  if (norm === "CW") return can(staff, "backoffice.view_cw");
  return can(staff, "backoffice.view_2w") && can(staff, "backoffice.view_4w") && can(staff, "backoffice.view_cw");
}

/**
 * Allows the Back Office team to upload the actual printable Policy Document for a claim
 * when payment mode is non-Online and the CSE did not attach a policy copy at /claim.
 */
export async function uploadBackOfficePolicyDocument(formData: FormData): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "backoffice.view") || !can(staff, "backoffice.upload_doc")) {
    return fail(NOT_ALLOWED);
  }

  const claimId = String(formData.get("claim_id") ?? "").trim();
  if (!UUID.test(claimId)) return fail("Invalid claim ID.");

  const fileCheck = checkFile(formData.get("document"));
  if (fileCheck.error) return fail(fileCheck.error);
  if (!fileCheck.file) return fail("Choose a PDF, JPG, PNG, or WebP policy document.");
  const file = fileCheck.file;

  const db = await createClient();
  const writer = createAdminClient() ?? db;

  const claimRes = await writer
    .from("claims")
    .select("id, vehicle_reg_no, vehicle_category, policy_id, payment_mode, document_path, document_type, remarks")
    .eq("id", claimId)
    .maybeSingle();
  if (claimRes.error) return fail(dbMessage(claimRes.error));
  if (!claimRes.data) return fail("Claim record not found.");

  const claim = claimRes.data as {
    id: string;
    vehicle_reg_no: string;
    vehicle_category: string | null;
    policy_id: string | null;
    payment_mode: string | null;
    document_path: string | null;
    document_type: string | null;
    remarks: string | null;
  };

  let resolvedCat = claim.vehicle_category;
  let userId: string | null = null;
  if (claim.policy_id) {
    const polRes = await writer
      .from("policies")
      .select("user_id, vehicle_category")
      .eq("id", claim.policy_id)
      .maybeSingle();
    if (polRes.data) {
      userId = (polRes.data.user_id as string | null) ?? null;
      if (!resolvedCat) resolvedCat = (polRes.data.vehicle_category as string | null) ?? null;
    }
  }

  if (!canAccessCategory(staff, resolvedCat)) {
    return fail("You do not have Back Office permission for this vehicle category.");
  }

  const alreadyHasPolicyDoc = Boolean(claim.document_path && !isPaymentProofDocType(claim.document_type));
  if (claim.payment_mode === "Online" && alreadyHasPolicyDoc) {
    return fail("Online claims already have the policy document uploaded at claim submission.");
  }

  const safeName = file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || "policy-document";
  let storedPath: string;

  if (userId && claim.policy_id) {
    const err = await storeDocument(writer, {
      userId,
      policyId: claim.policy_id,
      file,
      type: "Policy copy",
    });
    if (err) return fail(`Could not upload policy document: ${err}`);
    const latestDoc = await writer
      .from("policy_documents")
      .select("file_path")
      .eq("policy_id", claim.policy_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    storedPath =
      (latestDoc.data?.file_path as string | undefined) ??
      `${userId}/${claim.policy_id}/${Date.now()}-${safeName}`;
  } else {
    storedPath = `claims/${claim.id}/policy-doc/${Date.now()}-${safeName}`;
    const up = await writer.storage
      .from("DOCUMENTS")
      .upload(storedPath, file, { contentType: file.type, upsert: false });
    if (up.error) return fail(`Could not upload policy document: ${up.error.message}`);
  }

  let nextRemarks = claim.remarks;
  if (
    claim.document_path &&
    isPaymentProofDocType(claim.document_type) &&
    !(claim.remarks ?? "").includes(claim.document_path)
  ) {
    const tag = `[${claim.document_type || "Payment Proof"}: ${claim.document_path}]`;
    nextRemarks = nextRemarks ? `${nextRemarks} · ${tag}` : tag;
  }

  const updClaim = await writer
    .from("claims")
    .update({
      document_path: storedPath,
      document_type: "Policy copy",
      ...(nextRemarks !== claim.remarks ? { remarks: nextRemarks } : {}),
    })
    .eq("id", claim.id);
  if (updClaim.error) return fail(dbMessage(updClaim.error));

  // Add timeline note if a linked dispatch record exists (non-fatal)
  try {
    const dispRes = await writer
      .from("postage_dispatches")
      .select("id, dispatch_status, status_history")
      .eq("claim_id", claim.id)
      .maybeSingle();
    if (dispRes.data) {
      const nowIso = new Date().toISOString();
      const history = Array.isArray(dispRes.data.status_history)
        ? [...(dispRes.data.status_history as DispatchHistoryEntry[])]
        : [];
      history.push({
        status: dispRes.data.dispatch_status as DispatchStatus,
        label: "Policy Document Uploaded",
        note: "Uploaded by Back Office for printing",
        timestamp: nowIso,
        actor: staff.full_name || "Back Office",
      });
      await writer
        .from("postage_dispatches")
        .update({ status_history: history, updated_at: nowIso })
        .eq("id", dispRes.data.id);
    }
  } catch {
    /* Non-fatal if postage_dispatches is unavailable */
  }

  await audit(writer, staff.id, "backoffice.policy_doc_upload", "claims", claim.id);
  revalidatePath("/back-office");
  revalidatePath("/claims");
  revalidatePath("/dispatch");
  revalidatePath("/policies");
  return done(`Policy document uploaded for ${claim.vehicle_reg_no}.`);
}

/**
 * Marks a linked dispatch article from Pending Print -> Printed after Back Office prints the policy document.
 */
export async function markBackOfficePolicyPrinted(claimId: string): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "backoffice.view")) return fail(NOT_ALLOWED);
  if (!UUID.test(claimId)) return fail("Invalid claim ID.");

  const db = await createClient();
  const writer = createAdminClient() ?? db;

  const claimRes = await writer
    .from("claims")
    .select("id, vehicle_reg_no, vehicle_category, policy_id")
    .eq("id", claimId)
    .maybeSingle();
  if (claimRes.error || !claimRes.data) return fail("Claim record not found.");

  let resolvedCat = claimRes.data.vehicle_category as string | null;
  if (!resolvedCat && claimRes.data.policy_id) {
    const pol = await writer
      .from("policies")
      .select("vehicle_category")
      .eq("id", claimRes.data.policy_id)
      .maybeSingle();
    resolvedCat = (pol.data?.vehicle_category as string | null) ?? null;
  }
  if (!canAccessCategory(staff, resolvedCat)) {
    return fail(NOT_ALLOWED);
  }

  const dispRes = await writer
    .from("postage_dispatches")
    .select("id, dispatch_status, printed_at, status_history")
    .eq("claim_id", claimId)
    .maybeSingle();
  if (dispRes.error) return fail(dbMessage(dispRes.error));
  if (!dispRes.data) return fail("No dispatch queue record linked to this claim yet.");
  if (dispRes.data.dispatch_status !== "pending_print") {
    return done(`Already marked ${dispRes.data.dispatch_status}.`);
  }

  const nowIso = new Date().toISOString();
  const history = Array.isArray(dispRes.data.status_history)
    ? [...(dispRes.data.status_history as DispatchHistoryEntry[])]
    : [];
  history.push({
    status: "printed",
    label: "Printed",
    note: "Policy document printed by Back Office",
    timestamp: nowIso,
    actor: staff.full_name || "Back Office",
  });

  const upd = await writer
    .from("postage_dispatches")
    .update({
      dispatch_status: "printed",
      printed_at: dispRes.data.printed_at || nowIso,
      status_history: history,
      updated_at: nowIso,
    })
    .eq("id", dispRes.data.id);
  if (upd.error) return fail(dbMessage(upd.error));

  await audit(writer, staff.id, "backoffice.policy_printed", "postage_dispatches", dispRes.data.id as string);
  revalidatePath("/back-office");
  revalidatePath("/dispatch");
  return done(`Marked ${claimRes.data.vehicle_reg_no} policy as Printed.`);
}
