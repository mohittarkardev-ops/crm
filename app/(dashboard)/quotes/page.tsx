import Link from "next/link";
import { Calculator, CheckCircle2, Clock, Hourglass, Sparkles } from "lucide-react";
import { ModulePage } from "@/components/modules/module-page";
import { QuotesHubClient } from "@/components/quotes/saved-quotations-panel";
import { buttonStyles } from "@/components/ui/button";
import { ModuleEmptyCharacter } from "@/components/ui/characters";
import { MiniStat, StatRow } from "@/components/ui/mini-stat";
import { getQuotes } from "@/lib/data/engagement";
import { getAllQuotations } from "@/lib/data/quotations";
import { CATEGORY_OPTIONS, CLIENT_TYPE_OPTIONS, QUOTE_STATUS_OPTIONS } from "@/lib/options";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/server";

export default async function QuotesPage() {
  const staff = await requirePermission("quotes.view");
  const [{ rows, totalCount, stats }, savedQuotesRes] = await Promise.all([
    getQuotes(),
    getAllQuotations(),
  ]);

  const requestsView = (
    <ModulePage
      index={4}
      rows={rows}
      totalCount={totalCount}
      exportName="quote-requests"
      emptyLabel="No quote requests yet"
      emptyIllustration={<ModuleEmptyCharacter variant="quotes" />}
      rowHref="/quotes"
      search="Search user or policy…"
      filters={[
        { key: "status", label: "All statuses", options: QUOTE_STATUS_OPTIONS },
        { key: "category", label: "All categories", options: CATEGORY_OPTIONS },
        { key: "userType", label: "All users", options: CLIENT_TYPE_OPTIONS },
      ]}
      columns={[
        { key: "user", label: "Requested by", type: "person" },
        { key: "mobile", label: "Mobile" },
        { key: "policy", label: "Policy" },
        { key: "category", label: "Category", type: "chip" },
        { key: "requestedOn", label: "Requested on", type: "date" },
        { key: "status", label: "Status", type: "chip" },
      ]}
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Inbound app quote requests and live generated quotations.
        </p>
        {can(staff, "quotes.update") && (
          <Link href="/quotes/generator" className={buttonStyles("primary", "h-9 px-3.5 text-xs")}>
            <Calculator size={14} />
            New Live Quote
          </Link>
        )}
      </div>

      <StatRow>
        <MiniStat index={0} title="New" icon={Sparkles} value={stats.new} />
        <MiniStat index={1} title="Pending" icon={Hourglass} value={stats.pending} />
        <MiniStat index={2} title="In Progress" icon={Clock} value={stats.in_progress} />
        <MiniStat index={3} title="Renewed" icon={CheckCircle2} value={stats.renewed} />
      </StatRow>

      <QuotesHubClient
        requestsCount={totalCount}
        quotations={savedQuotesRes.rows}
        requestsView={requestsView}
      />
    </div>
  );
}
