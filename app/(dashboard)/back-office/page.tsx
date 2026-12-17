import { BackOfficeClient } from "@/components/back-office/back-office-client";
import { getBackOfficeQueue } from "@/lib/data/back-office";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";
import type { VehicleCategory } from "@/lib/vehicle-catalog";

export default async function BackOfficePage() {
  const staff = await requirePermission("backoffice.view");

  const allowedCategories: VehicleCategory[] = [];
  if (can(staff, "backoffice.view_2w")) allowedCategories.push("2W");
  if (can(staff, "backoffice.view_4w")) allowedCategories.push("4W");
  if (can(staff, "backoffice.view_cw")) allowedCategories.push("CW");

  const { rows } = await getBackOfficeQueue(allowedCategories);

  return (
    <BackOfficeClient
      initialRows={rows}
      allowedCategories={allowedCategories}
      canUploadDoc={can(staff, "backoffice.upload_doc")}
      canViewDispatch={can(staff, "claims.view")}
    />
  );
}
