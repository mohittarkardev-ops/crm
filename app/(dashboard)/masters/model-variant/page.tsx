import { ModelVariantMasterClient } from "@/components/masters/model-variant-master-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterDropdownBundle, getMasterModelsVariants } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function ModelVariantMasterPage() {
  const staff = await requirePermission("masters.view");
  const [modelsRes, dropdowns] = await Promise.all([
    getMasterModelsVariants(),
    getMasterDropdownBundle(),
  ]);

  return (
    <div className="space-y-4">
      {modelsRes.missingColumns && <MasterMigrationBanner table="vehicle_catalog (variant columns)" />}
      <ModelVariantMasterClient
        initialRows={modelsRes.rows}
        manufacturers={dropdowns.manufacturers}
        fuelTypes={dropdowns.fuelTypes}
        canManage={can(staff, "masters.manage")}
      />
    </div>
  );
}
