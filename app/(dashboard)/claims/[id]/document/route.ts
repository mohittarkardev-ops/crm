import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeVehicleCategory } from "@/lib/vehicle-catalog";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Opens (or downloads with ?download=1) a policy document or payment proof attached to a claim
 * from the private DOCUMENTS bucket using a fresh 60-second signed URL.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { staff } = await getStaff();
  const hasFullClaimsAccess =
    staff &&
    (can(staff, "claims.view") || can(staff, "claims.approve") || can(staff, "claims.create"));
  const hasBackOfficeAccess =
    staff && (can(staff, "backoffice.view") || can(staff, "backoffice.upload_doc"));

  if (!hasFullClaimsAccess && !hasBackOfficeAccess) {
    return new NextResponse("Not allowed", { status: 403 });
  }

  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Claim not found", { status: 404 });

  const db = await createClient();
  const reader = createAdminClient() ?? db;
  const { data: claim, error: claimErr } = await reader
    .from("claims")
    .select("document_path, remarks, vehicle_category, policy_id")
    .eq("id", id)
    .maybeSingle();

  if (claimErr) return new NextResponse(claimErr.message, { status: 500 });
  if (!claim) return new NextResponse("Claim not found", { status: 404 });

  if (!hasFullClaimsAccess && staff) {
    let cat = normalizeVehicleCategory(claim.vehicle_category as string | null);
    if (!cat && claim.policy_id) {
      const { data: pol } = await reader
        .from("policies")
        .select("vehicle_category")
        .eq("id", claim.policy_id)
        .maybeSingle();
      cat = normalizeVehicleCategory(pol?.vehicle_category as string | null);
    }
    const allowedCat =
      (cat === "2W" && can(staff, "backoffice.view_2w")) ||
      (cat === "4W" && can(staff, "backoffice.view_4w")) ||
      (cat === "CW" && can(staff, "backoffice.view_cw"));
    if (!allowedCat) {
      return new NextResponse("Not allowed for this vehicle category", { status: 403 });
    }
  }

  const requestedPath = request.nextUrl.searchParams.get("path")?.trim();
  let targetPath: string | null = (claim.document_path as string | null) ?? null;

  if (requestedPath) {
    const allowedPrefix = `claims/${id}/`;
    const inRemarks = typeof claim.remarks === "string" && claim.remarks.includes(requestedPath);
    if (requestedPath.startsWith(allowedPrefix) && (inRemarks || requestedPath === claim.document_path)) {
      targetPath = requestedPath;
    } else {
      return new NextResponse("Requested document path not found on this claim", { status: 404 });
    }
  }

  if (!targetPath) return new NextResponse("No document attached to this claim", { status: 404 });

  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await reader.storage
    .from("DOCUMENTS")
    .createSignedUrl(targetPath, 60, download ? { download: true } : undefined);

  if (error || !data) return new NextResponse(error?.message ?? "Could not open this file", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
