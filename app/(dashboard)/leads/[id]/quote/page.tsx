import { notFound } from "next/navigation";
import { QuoteCalculatorClient } from "@/components/leads/quote-calculator-client";
import { getMasterCompanies, getMasterDropdownBundle, getMasterLookups, getMasterModelsVariants } from "@/lib/data/masters";
import { getQuotationForLead } from "@/lib/data/quotations";
import { getAddonRateRules, getDiscountRules, getLeadById } from "@/lib/data/rate-matrices";
import { requirePermission } from "@/lib/rbac/server";

export default async function LeadQuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ company?: string }>;
}) {
  await requirePermission("masters.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [lead, companiesRes, dropdowns, coveragesRes, addonRatesRes, discountRulesRes, existingRes, modelsRes] =
    await Promise.all([
      getLeadById(id),
      getMasterCompanies(),
      getMasterDropdownBundle(),
      getMasterLookups("policy_coverage"),
      getAddonRateRules(),
      getDiscountRules(),
      getQuotationForLead(id),
      getMasterModelsVariants(),
    ]);

  if (!lead) notFound();

  const coverages = coveragesRes.rows
    .filter((c) => c.is_active)
    .map((c) => (c.description?.trim() ? `${c.name}: ${c.description.trim()}` : c.name));

  return (
    <QuoteCalculatorClient
      source={{
        mode: "lead",
        backHref: "/leads",
        backLabel: "Back to Leads",
        leadId: lead.id,
        userId: lead.linked_user_id ?? null,
        policyId: lead.linked_policy_id ?? null,
        existingQuotation: existingRes.quotation,
        lead,
      }}
      initialCompany={sp.company}
      companies={companiesRes.rows}
      dropdowns={dropdowns}
      modelVariants={modelsRes.rows}
      coverages={coverages}
      addonRates={addonRatesRes.rows}
      discountRules={discountRulesRes.rows}
    />
  );
}
