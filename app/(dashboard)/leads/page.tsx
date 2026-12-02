import { LeadsClient } from "@/components/leads/leads-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterCompanies, getMasterDataRows, getMasterDropdownBundle } from "@/lib/data/masters";
import { getAddonRateRules, getDiscountRules, type ExtendedMasterDataRow } from "@/lib/data/rate-matrices";
import { requirePermission } from "@/lib/rbac/server";

export default async function LeadsPage() {
  await requirePermission("masters.view");
  const [dataRes, dropdowns, companiesRes, addonRatesRes, discountRulesRes] = await Promise.all([
    getMasterDataRows(),
    getMasterDropdownBundle(),
    getMasterCompanies(),
    getAddonRateRules(),
    getDiscountRules(),
  ]);

  return (
    <div className="space-y-4">
      {(dataRes.missingTable || addonRatesRes.missingTable || discountRulesRes.missingTable) && (
        <MasterMigrationBanner table="master_data / rate matrices (migration 0027)" />
      )}
      <LeadsClient
        initialRows={dataRes.rows as ExtendedMasterDataRow[]}
        dropdowns={dropdowns}
        companies={companiesRes.rows}
        addonRates={addonRatesRes.rows}
        discountRules={discountRulesRes.rows}
      />
    </div>
  );
}
