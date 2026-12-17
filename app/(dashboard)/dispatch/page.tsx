import { DispatchClient } from "@/components/dispatch/dispatch-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getPostageDispatches } from "@/lib/data/dispatch";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function DispatchPage() {
  const staff = await requirePermission("claims.view");
  const res = await getPostageDispatches();

  if (res.missingTable) {
    return (
      <MasterMigrationBanner
        table="postage_dispatches"
        migrationFile="supabase/migrations/0030_postage_dispatches.sql"
      />
    );
  }

  const canUploadDoc =
    can(staff, "claims.view") || can(staff, "policies.edit") || can(staff, "masters.manage");
  const canViewPaymentAmount =
    can(staff, "claims.view") || can(staff, "claims.approve") || can(staff, "policies.view");

  return (
    <DispatchClient
      initialRows={res.rows}
      canUploadDoc={canUploadDoc}
      canViewPaymentAmount={canViewPaymentAmount}
    />
  );
}
