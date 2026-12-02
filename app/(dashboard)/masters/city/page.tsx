import { CityMasterClient } from "@/components/masters/city-master-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterCities } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function CityMasterPage() {
  const staff = await requirePermission("masters.view");
  const { rows, missingTable } = await getMasterCities();

  return (
    <div className="space-y-4">
      {missingTable && <MasterMigrationBanner table="master_cities" />}
      <CityMasterClient initialRows={rows} canManage={can(staff, "masters.manage")} />
    </div>
  );
}
