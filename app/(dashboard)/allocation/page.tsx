import { AllocationClient } from "@/components/leads/allocation-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterDataRows, getMasterDropdownBundle } from "@/lib/data/masters";
import { getActiveStaffList, type ExtendedMasterDataRow } from "@/lib/data/rate-matrices";
import { requirePermission } from "@/lib/rbac/server";

export default async function AllocationPage() {
  await requirePermission("masters.manage");
  const [dataRes, staffList, dropdowns] = await Promise.all([
    getMasterDataRows(),
    getActiveStaffList(),
    getMasterDropdownBundle(),
  ]);

  return (
    <div className="space-y-4">
      {dataRes.missingTable && <MasterMigrationBanner table="master_data (migration 0026/0027)" />}
      <AllocationClient
        initialRows={dataRes.rows as ExtendedMasterDataRow[]}
        staffList={staffList}
        dropdowns={dropdowns}
      />
    </div>
  );
}
