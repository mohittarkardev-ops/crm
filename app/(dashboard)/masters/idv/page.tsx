import { IdvMasterClient } from "@/components/masters/idv-master-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterDropdownBundle, getMasterIdvs } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function IdvMasterPage() {
  const staff = await requirePermission("masters.view");
  const [idvsRes, dropdowns] = await Promise.all([
    getMasterIdvs(),
    getMasterDropdownBundle(),
  ]);

  return (
    <div className="space-y-4">
      {idvsRes.missingTable && (
        <MasterMigrationBanner
          table="master_idvs"
          migrationFile="supabase/migrations/0031_idv_master_and_city_zone.sql"
        />
      )}
      <IdvMasterClient
        initialRows={idvsRes.rows}
        dropdowns={dropdowns}
        canManage={can(staff, "masters.manage")}
      />
    </div>
  );
}
