"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/module-types";
import { audit, checkFile, dbMessage, done, fail, NOT_ALLOWED, NOT_STAFF, storeDocument } from "@/lib/actions/shared";
import { getStaff } from "@/lib/auth";
import {
  DISPATCH_STATUS_LABELS,
  isPaymentProofDocType,
  isValidStatusTransition,
  type DispatchHistoryEntry,
  type DispatchStatus,
} from "@/lib/dispatch-constants";
import { todayIST } from "@/lib/dates";
import { can } from "@/lib/rbac/permissions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateDispatchAddress(payload: {
  id: string;
  recipient_name: string;
  recipient_mobile?: string;
  shipping_address: string;
  shipping_city?: string;
  shipping_state?: string;
  shipping_pincode?: string;
  address_confirmed?: boolean;
}): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "claims.view") && !can(staff, "policies.edit") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }
  if (!UUID.test(payload.id)) return fail("Invalid dispatch ID.");
  if (!payload.recipient_name.trim()) return fail("Recipient name is required.");
  if (!payload.shipping_address.trim()) return fail("Shipping address is required.");

  const db = await createClient();
  const res = await db
    .from("postage_dispatches")
    .update({
      recipient_name: payload.recipient_name.trim(),
      recipient_mobile: payload.recipient_mobile?.trim() || null,
      shipping_address: payload.shipping_address.trim(),
      shipping_city: payload.shipping_city?.trim() || null,
      shipping_state: payload.shipping_state?.trim() || null,
      shipping_pincode: payload.shipping_pincode?.trim() || null,
      address_confirmed: payload.address_confirmed ?? true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", payload.id);

  if (res.error) return fail(dbMessage(res.error));
  await audit(db, staff.id, "dispatch.address_update", "postage_dispatches", payload.id);
  revalidatePath("/dispatch");
  return done("Shipping address updated and confirmed.");
}

export async function updateDispatchTracking(payload: {
  id: string;
  dispatch_status: DispatchStatus;
  service_type: string;
  consignment_no?: string;
  remarks?: string;
  event_date?: string;
}): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "claims.view") && !can(staff, "policies.edit") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }
  if (!UUID.test(payload.id)) return fail("Invalid dispatch ID.");

  const cleanConsignment = payload.consignment_no?.trim().toUpperCase() || null;
  if (
    ["dispatched", "in_transit", "delivered"].includes(payload.dispatch_status) &&
    payload.service_type.toLowerCase().includes("india post") &&
    !cleanConsignment
  ) {
    return fail("Enter the India Post consignment / tracking number before marking as Dispatched.");
  }

  const db = await createClient();
  const existing = await db
    .from("postage_dispatches")
    .select("status_history, printed_at, dispatched_at, delivered_at, dispatch_status")
    .eq("id", payload.id)
    .maybeSingle();
  if (existing.error || !existing.data) return fail("Dispatch record not found.");

  const currentStatus = (existing.data.dispatch_status as DispatchStatus) || "pending_print";
  if (!isValidStatusTransition(currentStatus, payload.dispatch_status)) {
    return fail(
      `Cannot move backwards from "${DISPATCH_STATUS_LABELS[currentStatus]}" to "${DISPATCH_STATUS_LABELS[payload.dispatch_status]}".`,
    );
  }

  const nowIso = new Date().toISOString();
  const today = todayIST();
  const eventIso =
    payload.event_date && payload.event_date < today
      ? `${payload.event_date}T12:00:00+05:30`
      : nowIso;
  const history = Array.isArray(existing.data.status_history)
    ? [...(existing.data.status_history as DispatchHistoryEntry[])]
    : [];

  const statusLabel = DISPATCH_STATUS_LABELS[payload.dispatch_status] || payload.dispatch_status;
  const statusChanged = payload.dispatch_status !== currentStatus;
  if (statusChanged) {
    history.push({
      status: payload.dispatch_status,
      label: statusLabel,
      note:
        [
          cleanConsignment ? `Consignment: ${cleanConsignment}` : "",
          payload.remarks?.trim() || "",
        ]
          .filter(Boolean)
          .join(" · ") || null,
      timestamp: eventIso,
      actor: staff.full_name || "Back Office",
    });
  }

  const res = await db
    .from("postage_dispatches")
    .update({
      dispatch_status: payload.dispatch_status,
      service_type: payload.service_type,
      consignment_no: cleanConsignment,
      remarks: payload.remarks?.trim() || null,
      printed_at:
        payload.dispatch_status === "printed" && !existing.data.printed_at
          ? eventIso
          : existing.data.printed_at,
      dispatched_at:
        ["dispatched", "in_transit", "delivered"].includes(payload.dispatch_status) && !existing.data.dispatched_at
          ? eventIso
          : existing.data.dispatched_at,
      delivered_at:
        payload.dispatch_status === "delivered"
          ? eventIso
          : existing.data.delivered_at,
      status_history: history,
      updated_at: nowIso,
    })
    .eq("id", payload.id);

  if (res.error) return fail(dbMessage(res.error));
  await audit(db, staff.id, "dispatch.tracking_update", "postage_dispatches", payload.id);
  revalidatePath("/dispatch");
  return done(`Dispatch updated to ${statusLabel}.`);
}

export async function bulkMarkPrinted(ids: string[]): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "claims.view") && !can(staff, "policies.edit") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }
  const validIds = ids.filter((id) => UUID.test(id));
  if (validIds.length === 0) return fail("Select at least one dispatch record.");

  const db = await createClient();
  const rowsRes = await db
    .from("postage_dispatches")
    .select("id, dispatch_status, printed_at, status_history")
    .in("id", validIds);
  if (rowsRes.error) return fail(dbMessage(rowsRes.error));

  const nowIso = new Date().toISOString();
  let updated = 0;

  for (const r of rowsRes.data ?? []) {
    if (r.dispatch_status !== "pending_print") continue;
    const history = Array.isArray(r.status_history) ? [...(r.status_history as DispatchHistoryEntry[])] : [];
    history.push({
      status: "printed",
      label: "Printed",
      note: "Address label / cover letter printed",
      timestamp: nowIso,
      actor: staff.full_name || "Back Office",
    });
    const up = await db
      .from("postage_dispatches")
      .update({
        dispatch_status: "printed",
        printed_at: r.printed_at || nowIso,
        status_history: history,
        updated_at: nowIso,
      })
      .eq("id", r.id);
    if (!up.error) updated += 1;
  }

  revalidatePath("/dispatch");
  return done(
    updated > 0
      ? `Printed PDF generated and marked ${updated} pending item(s) as Printed.`
      : "Printed PDF generated.",
  );
}

export async function bulkUpdateDispatchStatus(
  ids: string[],
  nextStatus: DispatchStatus,
): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "claims.view") && !can(staff, "policies.edit") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }
  const validIds = ids.filter((id) => UUID.test(id));
  if (validIds.length === 0) return fail("Select at least one dispatch record.");

  const db = await createClient();
  const rowsRes = await db
    .from("postage_dispatches")
    .select("id, dispatch_status, printed_at, dispatched_at, delivered_at, status_history")
    .in("id", validIds);
  if (rowsRes.error) return fail(dbMessage(rowsRes.error));

  const nowIso = new Date().toISOString();
  const label = DISPATCH_STATUS_LABELS[nextStatus] || nextStatus;
  let updated = 0;

  for (const r of rowsRes.data ?? []) {
    const cur = (r.dispatch_status as DispatchStatus) || "pending_print";
    if (cur === nextStatus || !isValidStatusTransition(cur, nextStatus)) continue;
    const history = Array.isArray(r.status_history) ? [...(r.status_history as DispatchHistoryEntry[])] : [];
    history.push({
      status: nextStatus,
      label,
      note: null,
      timestamp: nowIso,
      actor: staff.full_name || "Back Office",
    });
    const up = await db
      .from("postage_dispatches")
      .update({
        dispatch_status: nextStatus,
        printed_at: nextStatus === "printed" && !r.printed_at ? nowIso : r.printed_at,
        dispatched_at:
          ["dispatched", "in_transit", "delivered"].includes(nextStatus) && !r.dispatched_at
            ? nowIso
            : r.dispatched_at,
        delivered_at: nextStatus === "delivered" ? nowIso : r.delivered_at,
        status_history: history,
        updated_at: nowIso,
      })
      .eq("id", r.id);
    if (!up.error) updated += 1;
  }

  revalidatePath("/dispatch");
  if (updated === 0) return fail(`No selected items could advance to ${label}.`);
  return done(`Marked ${updated} article(s) as ${label}.`);
}

export async function createManualDispatch(payload: {
  registration_no: string;
  recipient_name: string;
  recipient_mobile?: string;
  shipping_address: string;
  shipping_city?: string;
  shipping_state?: string;
  shipping_pincode?: string;
  policy_number?: string;
  insurer_name?: string;
  service_type?: string;
}): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "claims.view") && !can(staff, "policies.edit") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }

  const reg = payload.registration_no.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!reg) return fail("Registration number is required.");
  if (!payload.recipient_name.trim()) return fail("Recipient name is required.");
  if (!payload.shipping_address.trim()) return fail("Shipping address is required.");

  const db = await createClient();
  const nowIso = new Date().toISOString();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const trackingCode = `SD-${reg.slice(0, 6)}-${suffix}`;

  const res = await db.from("postage_dispatches").insert({
    tracking_code: trackingCode,
    registration_no: reg,
    policy_number: payload.policy_number?.trim() || null,
    insurer_name: payload.insurer_name?.trim() || null,
    recipient_name: payload.recipient_name.trim(),
    recipient_mobile: payload.recipient_mobile?.trim() || null,
    shipping_address: payload.shipping_address.trim(),
    shipping_city: payload.shipping_city?.trim() || null,
    shipping_state: payload.shipping_state?.trim() || null,
    shipping_pincode: payload.shipping_pincode?.trim() || null,
    address_confirmed: true,
    service_type: payload.service_type || "India Post - Speed Post",
    dispatch_status: "pending_print",
    claimed_by_name: staff.full_name || "Back Office",
    status_history: [
      {
        status: "pending_print",
        label: "Pending Print",
        note: "Queued manually from Printing & Dispatch",
        timestamp: nowIso,
        actor: staff.full_name || "Back Office",
      },
    ],
  });

  if (res.error) return fail(dbMessage(res.error));
  revalidatePath("/dispatch");
  return done(`Dispatch ${trackingCode} queued for printing.`);
}

/**
 * Allows Back Office (Printing & Dispatch) staff to upload the actual printable Policy Document
 * when a claim was submitted on a non-Online payment mode without a policy copy attached.
 */
export async function uploadDispatchPolicyDocument(formData: FormData): Promise<ActionState> {
  const { staff } = await getStaff();
  if (!staff) return fail(NOT_STAFF);
  if (!can(staff, "claims.view") && !can(staff, "policies.edit") && !can(staff, "masters.manage")) {
    return fail(NOT_ALLOWED);
  }

  const dispatchId = String(formData.get("dispatch_id") ?? "").trim();
  if (!UUID.test(dispatchId)) return fail("Invalid dispatch record ID.");

  const fileCheck = checkFile(formData.get("document"));
  if (fileCheck.error) return fail(fileCheck.error);
  if (!fileCheck.file) return fail("Choose a PDF, JPG, PNG, or WebP policy document.");
  const file = fileCheck.file;

  const db = await createClient();
  const writer = createAdminClient() ?? db;

  const rowRes = await writer
    .from("postage_dispatches")
    .select("id, claim_id, policy_id, user_id, registration_no, dispatch_status, remarks, status_history")
    .eq("id", dispatchId)
    .maybeSingle();
  if (rowRes.error) return fail(dbMessage(rowRes.error));
  if (!rowRes.data) return fail("Dispatch record not found.");

  const dispatch = rowRes.data as {
    id: string;
    claim_id: string | null;
    policy_id: string | null;
    user_id: string | null;
    registration_no: string;
    dispatch_status: DispatchStatus;
    remarks: string | null;
    status_history: DispatchHistoryEntry[] | null;
  };

  const safeName = file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || "policy-document";
  const nowIso = new Date().toISOString();
  let storedPath: string;

  if (dispatch.user_id && dispatch.policy_id) {
    const err = await storeDocument(writer, {
      userId: dispatch.user_id,
      policyId: dispatch.policy_id,
      file,
      type: "Policy copy",
    });
    if (err) return fail(`Could not upload policy document: ${err}`);

    const latestDoc = await writer
      .from("policy_documents")
      .select("file_path")
      .eq("policy_id", dispatch.policy_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    storedPath = (latestDoc.data?.file_path as string | undefined) ?? `${dispatch.user_id}/${dispatch.policy_id}/${safeName}`;
  } else {
    const prefix = dispatch.claim_id ? `claims/${dispatch.claim_id}/policy-doc` : `dispatch/${dispatch.id}/policy-doc`;
    storedPath = `${prefix}/${Date.now()}-${safeName}`;
    const up = await writer.storage
      .from("DOCUMENTS")
      .upload(storedPath, file, { contentType: file.type, upsert: false });
    if (up.error) return fail(`Could not upload policy document: ${up.error.message}`);
  }

  if (dispatch.claim_id) {
    const claimRes = await writer
      .from("claims")
      .select("document_path, document_type, remarks")
      .eq("id", dispatch.claim_id)
      .maybeSingle();
    if (!claimRes.error && claimRes.data) {
      const prevPath = claimRes.data.document_path as string | null;
      const prevType = claimRes.data.document_type as string | null;
      let nextRemarks = (claimRes.data.remarks as string | null) ?? null;
      if (prevPath && isPaymentProofDocType(prevType) && !(nextRemarks ?? "").includes(prevPath)) {
        const tag = `[${prevType || "Payment Proof"}: ${prevPath}]`;
        nextRemarks = nextRemarks ? `${nextRemarks} · ${tag}` : tag;
      }
      const updClaim = await writer
        .from("claims")
        .update({
          document_path: storedPath,
          document_type: "Policy copy",
          ...(nextRemarks !== claimRes.data.remarks ? { remarks: nextRemarks } : {}),
        })
        .eq("id", dispatch.claim_id);
      if (updClaim.error) return fail(dbMessage(updClaim.error));
    }
  } else {
    const tag = `[Policy Doc: ${storedPath}]`;
    const nextRemarks = dispatch.remarks ? `${dispatch.remarks} · ${tag}` : tag;
    await writer.from("postage_dispatches").update({ remarks: nextRemarks }).eq("id", dispatch.id);
  }

  const history = Array.isArray(dispatch.status_history) ? [...dispatch.status_history] : [];
  history.push({
    status: dispatch.dispatch_status,
    label: "Policy Document Uploaded",
    note: "Uploaded from Back Office Printing & Dispatch",
    timestamp: nowIso,
    actor: staff.full_name || "Back Office",
  });
  await writer
    .from("postage_dispatches")
    .update({ status_history: history, updated_at: nowIso })
    .eq("id", dispatch.id);

  await audit(writer, staff.id, "dispatch.policy_doc_upload", "postage_dispatches", dispatch.id);
  revalidatePath("/dispatch");
  revalidatePath("/claims");
  revalidatePath("/policies");
  return done(`Policy document uploaded for ${dispatch.registration_no}.`);
}
