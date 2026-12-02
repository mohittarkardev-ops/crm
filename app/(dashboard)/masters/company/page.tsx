import { CompanyMasterClient } from "@/components/masters/company-master-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterCompanies } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function CompanyMasterPage() {
  const staff = await requirePermission("masters.view");
  const { rows, missingColumns } = await getMasterCompanies();

  return (
    <div className="space-y-4">
      {missingColumns && <MasterMigrationBanner table="insurers (company master columns)" />}
      <CompanyMasterClient initialRows={rows} canManage={can(staff, "masters.manage")} />
    </div>
  );
}
