import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { extractDispatchPolicyDocPath, isPaymentProofDocType } from "@/lib/dispatch-constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Opens (or downloads with ?download=1) the actual printable Policy Document linked to a dispatch
 * article from `claims.document_path`, `policy_documents`, or `[Policy Doc: ...]` remarks.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { staff } = await getStaff();
  const allowed =
    staff &&
    (can(staff, "claims.view") ||
      can(staff, "claims.approve") ||
      can(staff, "policies.view") ||
      can(staff, "policies.edit") ||
      can(staff, "masters.manage"));
  if (!allowed) return new NextResponse("Not allowed", { status: 403 });

  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Dispatch record not found", { status: 404 });

  const db = await createClient();
  const reader = createAdminClient() ?? db;
  const { data: dispatch, error: dispErr } = await reader
    .from("postage_dispatches")
    .select("claim_id, policy_id, remarks")
    .eq("id", id)
    .maybeSingle();

  if (dispErr) return new NextResponse(dispErr.message, { status: 500 });
  if (!dispatch) return new NextResponse("Dispatch record not found", { status: 404 });

  let targetPath: string | null = null;

  if (dispatch.claim_id) {
    const { data: claim } = await reader
      .from("claims")
      .select("document_path, document_type")
      .eq("id", dispatch.claim_id)
      .maybeSingle();
    if (claim?.document_path && !isPaymentProofDocType(claim.document_type as string | null)) {
      targetPath = claim.document_path as string;
    }
  }

  if (!targetPath && dispatch.policy_id) {
    const { data: docs } = await reader
      .from("policy_documents")
      .select("file_path, document_type")
      .eq("policy_id", dispatch.policy_id)
      .order("created_at", { ascending: false })
      .limit(10);
    const match = (docs ?? []).find((d) => !isPaymentProofDocType(d.document_type as string | null));
    if (match?.file_path) targetPath = match.file_path as string;
  }

  if (!targetPath) {
    targetPath = extractDispatchPolicyDocPath(dispatch.remarks as string | null);
  }

  if (!targetPath) {
    return new NextResponse("No policy document uploaded for this article yet", { status: 404 });
  }

  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await reader.storage
    .from("DOCUMENTS")
    .createSignedUrl(targetPath, 60, download ? { download: true } : undefined);

  if (error || !data) {
    return new NextResponse(error?.message ?? "Could not open policy document", { status: 404 });
  }
  return NextResponse.redirect(data.signedUrl);
}
