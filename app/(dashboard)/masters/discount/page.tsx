import { DiscountRuleMatrixClient } from "@/components/masters/discount-rule-matrix-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterDropdownBundle } from "@/lib/data/masters";
import { getDiscountRules } from "@/lib/data/rate-matrices";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function DiscountRuleMatrixPage() {
  const staff = await requirePermission("masters.view");
  const [rulesRes, dropdowns] = await Promise.all([
    getDiscountRules(),
    getMasterDropdownBundle(),
  ]);

  return (
    <div className="space-y-4">
      {rulesRes.missingTable && <MasterMigrationBanner table="master_discount_rules (migration 0027)" />}
      <DiscountRuleMatrixClient
        initialRows={rulesRes.rows}
        dropdowns={dropdowns}
        canManage={can(staff, "masters.manage")}
      />
    </div>
  );
}
