import { AddonRateMatrixClient } from "@/components/masters/addon-rate-matrix-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterDropdownBundle } from "@/lib/data/masters";
import { getAddonRateRules } from "@/lib/data/rate-matrices";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function AddonRateMatrixPage() {
  const staff = await requirePermission("masters.view");
  const [ratesRes, dropdowns] = await Promise.all([
    getAddonRateRules(),
    getMasterDropdownBundle(),
  ]);

  return (
    <div className="space-y-4">
      {ratesRes.missingTable && <MasterMigrationBanner table="master_addon_rates (migration 0027)" />}
      <AddonRateMatrixClient
        initialRows={ratesRes.rows}
        dropdowns={dropdowns}
        canManage={can(staff, "masters.manage")}
      />
    </div>
  );
}
