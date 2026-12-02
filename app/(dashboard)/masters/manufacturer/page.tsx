import { ManufacturerMasterClient } from "@/components/masters/manufacturer-master-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterManufacturers } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function ManufacturerMasterPage() {
  const staff = await requirePermission("masters.view");
  const { rows, missingTable } = await getMasterManufacturers();

  return (
    <div className="space-y-4">
      {missingTable && <MasterMigrationBanner table="master_manufacturers" />}
      <ManufacturerMasterClient initialRows={rows} canManage={can(staff, "masters.manage")} />
    </div>
  );
}
