"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Calculator, ExternalLink, Search, Trash2 } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CONTROL } from "@/components/ui/field";
import { InsurerLogo } from "@/components/ui/insurer-logo";
import { Segmented } from "@/components/ui/segmented";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import { deleteQuotation } from "@/lib/actions/quotations";
import { cn } from "@/lib/cn";
import type { QuotationRow } from "@/lib/data/quotations";
import { formatDate, formatINR } from "@/lib/format";

export function QuotesHubClient({
  requestsCount,
  quotations,
  requestsView,
}: {
  requestsCount: number;
  quotations: QuotationRow[];
  requestsView: ReactNode;
}) {
  const [tab, setTab] = useState<"requests" | "quotations">("requests");
  const [rows, setRows] = useState<QuotationRow[]>(quotations);
  useEffect(() => {
    setRows(quotations);
  }, [quotations]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => {
    setPage(1);
  }, [query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (item) =>
        item.quote_number.toLowerCase().includes(q) ||
        (item.customer_name ?? "").toLowerCase().includes(q) ||
        (item.customer_mobile ?? "").toLowerCase().includes(q) ||
        (item.registration_no ?? "").toLowerCase().includes(q) ||
        item.company_name.toLowerCase().includes(q),
    );
  }, [rows, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  async function handleDelete(id: string) {
    const res = await deleteQuotation(id);
    if (!res.ok) {
      toast(res.error ?? "Failed to delete quotation.", "error");
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
    toast(res.message ?? "Quotation deleted.");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Quotes section"
          options={[
            { value: "requests", label: `App Requests (${requestsCount})` },
            { value: "quotations", label: `Saved Quotations (${rows.length})` },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === "requests" ? (
        requestsView
      ) : (
        <Card>
          <CardHeader
            title={
              <div>
                <span>Saved Live Quotations</span>
                <p className="mt-0.5 text-xs font-normal text-ink-muted">
                  All generated and revised quotations across App Requests, Leads, and Standalone Quotes.
                </p>
              </div>
            }
            action={
              <div className="relative w-64">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search QT#, customer, reg no…"
                  className={cn(CONTROL, "h-9 pl-8 text-xs")}
                />
              </div>
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
                  <th className="py-2.5 pr-4 font-medium">Quote #</th>
                  <th className="py-2.5 pr-4 font-medium">Customer</th>
                  <th className="py-2.5 pr-4 font-medium">Vehicle</th>
                  <th className="py-2.5 pr-4 font-medium">Insurer</th>
                  <th className="py-2.5 pr-4 font-medium text-right">IDV</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Final Payable</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Updated</th>
                  <th className="py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-ink-muted">
                      No saved quotations yet. Click &ldquo;New Live Quote&rdquo; above to create one.
                    </td>
                  </tr>
                ) : (
                  paged.map((q) => (
                    <tr key={q.id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                      <td className="py-2.5 pr-4 font-mono font-bold text-ink">
                        {q.quote_number}{" "}
                        <span className="ml-1 text-[10px] font-normal text-ink-muted">v{q.version}</span>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-ink">{q.customer_name || "Valued Customer"}</div>
                        <div className="text-[11px] tabular-nums text-ink-muted">{q.customer_mobile || "—"}</div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-mono font-semibold text-ink">{q.registration_no || "—"}</div>
                        <div className="text-[11px] text-ink-muted">
                          {[q.manufacturer_name, q.model, q.variant].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2">
                          <InsurerLogo name={q.company_name} logoUrl={q.company_logo_url} size="sm" />
                          <span className="font-medium text-ink">{q.company_name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-ink">{formatINR(q.idv)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums font-bold text-ink">
                        {formatINR(q.final_payable_premium)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Chip tone={q.status === "revised" ? "accent" : "positive"}>{q.status}</Chip>
                      </td>
                      <td className="py-2.5 pr-4 tabular-nums text-ink-muted">
                        {formatDate(q.updated_at.slice(0, 10))}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/quotes/generator?quotationId=${q.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-control bg-accent px-2.5 text-xs font-semibold text-ink hover:bg-accent-strong"
                          >
                            <Calculator size={13} />
                            Edit
                          </Link>
                          {q.quote_request_id && (
                            <Link
                              href={`/quotes/${q.quote_request_id}`}
                              title="Open linked Quote Request"
                              className="inline-flex h-8 items-center rounded-control border border-divider px-2 text-ink-muted hover:text-ink"
                            >
                              <ExternalLink size={13} />
                            </Link>
                          )}
                          <ConfirmButton
                            title={`Delete ${q.quote_number}?`}
                            ariaLabel={`Delete ${q.quote_number}`}
                            className="inline-flex h-8 items-center rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-negative transition-colors"
                            onConfirm={() => void handleDelete(q.id)}
                          >
                            <Trash2 size={14} />
                          </ConfirmButton>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            total={filtered.length}
            page={safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </Card>
      )}
    </div>
  );
}
