import { ConvertedClient } from "@/components/leads/converted-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterDataRows } from "@/lib/data/masters";
import type { ExtendedMasterDataRow } from "@/lib/data/rate-matrices";
import { requirePermission } from "@/lib/rbac/server";

export default async function ConvertedLeadsPage() {
  await requirePermission("masters.view");
  const dataRes = await getMasterDataRows();
  const convertedRows = (dataRes.rows as ExtendedMasterDataRow[]).filter((r) => {
    const st = (r.renewal_status ?? "").toLowerCase();
    return st === "converted" || st === "renewed";
  });

  return (
    <div className="space-y-4">
      {dataRes.missingTable && <MasterMigrationBanner table="master_data (migration 0027)" />}
      <ConvertedClient initialRows={convertedRows} />
    </div>
  );
}
