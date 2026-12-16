import { QuoteCalculatorClient, type QuoteGeneratorSource } from "@/components/leads/quote-calculator-client";
import { MasterMigrationBanner } from "@/components/masters/migration-banner";
import { getMasterCompanies, getMasterDropdownBundle, getMasterLookups, getMasterModelsVariants } from "@/lib/data/masters";
import {
  getQuotationById,
  getQuotationForLead,
  getQuotationForQuoteRequest,
  getQuoteRequestContext,
} from "@/lib/data/quotations";
import { getAddonRateRules, getDiscountRules, getLeadById } from "@/lib/data/rate-matrices";
import { requirePermission } from "@/lib/rbac/server";

export default async function UnifiedQuoteGeneratorPage({
  searchParams,
}: {
  searchParams: Promise<{
    quoteRequestId?: string;
    leadId?: string;
    quotationId?: string;
    company?: string;
  }>;
}) {
  await requirePermission("quotes.view");
  const sp = await searchParams;

  const [companiesRes, dropdowns, coveragesRes, addonRatesRes, discountRulesRes, modelsRes] = await Promise.all([
    getMasterCompanies(),
    getMasterDropdownBundle(),
    getMasterLookups("policy_coverage"),
    getAddonRateRules(),
    getDiscountRules(),
    getMasterModelsVariants(),
  ]);

  const coverages = coveragesRes.rows
    .filter((c) => c.is_active)
    .map((c) => (c.description?.trim() ? `${c.name}: ${c.description.trim()}` : c.name));

  let source: QuoteGeneratorSource = {
    mode: "standalone",
    backHref: "/quotes",
    backLabel: "Back to Quote Requests",
  };
  let missingTable = false;

  if (sp.quotationId) {
    const res = await getQuotationById(sp.quotationId);
    missingTable = res.missingTable;
    if (res.quotation) {
      const q = res.quotation;
      source = {
        mode: q.quote_request_id ? "quote_request" : q.lead_id ? "lead" : "standalone",
        backHref: q.quote_request_id ? `/quotes/${q.quote_request_id}` : q.lead_id ? "/leads" : "/quotes",
        backLabel: q.quote_request_id ? "Back to Quote Request" : q.lead_id ? "Back to Leads" : "Back to Quotes",
        quoteRequestId: q.quote_request_id,
        leadId: q.lead_id,
        userId: q.user_id,
        policyId: q.policy_id,
        existingQuotation: q,
      };
    }
  } else if (sp.quoteRequestId) {
    const [ctx, existingRes] = await Promise.all([
      getQuoteRequestContext(sp.quoteRequestId),
      getQuotationForQuoteRequest(sp.quoteRequestId),
    ]);
    missingTable = existingRes.missingTable;
    source = {
      mode: "quote_request",
      backHref: `/quotes/${sp.quoteRequestId}`,
      backLabel: "Back to Quote Request",
      quoteRequestId: sp.quoteRequestId,
      userId: ctx?.userId ?? null,
      policyId: ctx?.policyId ?? null,
      existingQuotation: existingRes.quotation,
      prefill: ctx
        ? {
            customerName: ctx.customerName,
            customerMobile: ctx.customerMobile,
            customerAddress: ctx.customerAddress,
            registrationNo: ctx.registrationNo,
            manufacturerName: ctx.manufacturerName,
            model: ctx.model,
            fuelType: ctx.fuelType,
            companyName: ctx.companyName,
            idv: ctx.idv,
            dueDate: ctx.dueDate,
            notes: ctx.notes,
          }
        : undefined,
    };
  } else if (sp.leadId) {
    const [lead, existingRes] = await Promise.all([
      getLeadById(sp.leadId),
      getQuotationForLead(sp.leadId),
    ]);
    missingTable = existingRes.missingTable;
    if (lead) {
      source = {
        mode: "lead",
        backHref: "/leads",
        backLabel: "Back to Leads",
        leadId: lead.id,
        userId: lead.linked_user_id ?? null,
        policyId: lead.linked_policy_id ?? null,
        existingQuotation: existingRes.quotation,
        lead,
      };
    }
  }

  return (
    <div className="space-y-4">
      {missingTable && (
        <MasterMigrationBanner
          table="quotations (migration 0028)"
          migrationFile="supabase/migrations/0028_unified_quotations.sql"
        />
      )}
      <QuoteCalculatorClient
        source={source}
        initialCompany={sp.company}
        companies={companiesRes.rows}
        dropdowns={dropdowns}
        modelVariants={modelsRes.rows}
        coverages={coverages}
        addonRates={addonRatesRes.rows}
        discountRules={discountRulesRes.rows}
      />
    </div>
  );
}
