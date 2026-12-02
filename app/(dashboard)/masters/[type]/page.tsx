import { notFound } from "next/navigation";
import { LookupMasterClient } from "@/components/masters/lookup-master-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterLookups, MASTER_LOOKUP_META, type MasterLookupSlug } from "@/lib/data/masters";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function LookupMasterPage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  const meta = MASTER_LOOKUP_META[type as MasterLookupSlug];
  if (!meta) notFound();

  const staff = await requirePermission("masters.view");
  const { rows, missingTable } = await getMasterLookups(meta.type);

  return (
    <div className="space-y-4">
      {missingTable && <MasterMigrationBanner table="master_lookups" />}
      <LookupMasterClient
        masterType={meta.type}
        title={meta.title}
        singular={meta.singular}
        description={meta.description}
        hasNumeric={meta.hasNumeric}
        numericLabel={meta.numericLabel}
        placeholderName={meta.placeholderName}
        initialRows={rows}
        canManage={can(staff, "masters.manage")}
      />
    </div>
  );
}
