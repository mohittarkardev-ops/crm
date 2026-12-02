import { MasterDataClient } from "@/components/masters/master-data-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterDataRows, getMasterDropdownBundle, getMasterModelsVariants } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function MasterDataPage() {
  const staff = await requirePermission("masters.view");
  const [dataRes, dropdowns, modelsRes] = await Promise.all([
    getMasterDataRows(),
    getMasterDropdownBundle(),
    getMasterModelsVariants(),
  ]);

  return (
    <div className="space-y-4">
      {dataRes.missingTable && <MasterMigrationBanner table="master_data" />}
      <MasterDataClient
        initialRows={dataRes.rows}
        dropdowns={dropdowns}
        modelVariants={modelsRes.rows}
        canManage={can(staff, "masters.manage")}
      />
    </div>
  );
}
