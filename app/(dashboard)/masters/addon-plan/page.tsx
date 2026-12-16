import { AddonPlanMasterClient } from "@/components/masters/addon-plan-master-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterAddonPlans, getMasterCompanies, getMasterLookups } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function AddonPlanMasterPage() {
  const staff = await requirePermission("masters.view");
  const [plansRes, companiesRes, coveragesRes] = await Promise.all([
    getMasterAddonPlans(),
    getMasterCompanies(),
    getMasterLookups("policy_coverage"),
  ]);

  return (
    <div className="space-y-4">
      {plansRes.missingTable && <MasterMigrationBanner table="master_addon_plans" />}
      <AddonPlanMasterClient
        initialRows={plansRes.rows}
        companies={companiesRes.rows.filter((c) => c.is_active).map((c) => ({ id: c.id, name: c.name }))}
        availableCoverages={coveragesRes.rows.filter((c) => c.is_active).map((c) => c.name)}
        canManage={can(staff, "masters.manage")}
      />
    </div>
  );
}
