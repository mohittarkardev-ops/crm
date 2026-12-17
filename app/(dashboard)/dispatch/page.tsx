import { DispatchClient } from "@/components/dispatch/dispatch-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getPostageDispatches } from "@/lib/data/dispatch";
import { requirePermission } from "@/lib/rbac/server";

export default async function DispatchPage() {
  await requirePermission("claims.view");
  const res = await getPostageDispatches();

  if (res.missingTable) {
    return (
      <MasterMigrationBanner
        table="postage_dispatches"
        migrationFile="supabase/migrations/0030_postage_dispatches.sql"
      />
    );
  }

  return <DispatchClient initialRows={res.rows} />;
}
