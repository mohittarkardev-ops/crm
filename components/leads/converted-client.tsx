"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { Download, ExternalLink, Pencil, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { DatePicker } from "@/components/ui/date-picker";
import { CONTROL } from "@/components/ui/field";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import { getLeadKycUrl, updateConvertedIssuance } from "@/lib/actions/rate-matrices";
import { cn } from "@/lib/cn";
import type { ExtendedMasterDataRow } from "@/lib/data/rate-matrices";
import { formatDate, formatINR } from "@/lib/format";

export function ConvertedClient({ initialRows }: { initialRows: ExtendedMasterDataRow[] }) {
  const [rows, setRows] = useState<ExtendedMasterDataRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [issuanceTab, setIssuanceTab] = useState<"all" | "issued" | "pending">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => {
    setPage(1);
  }, [issuanceTab, query]);

  const [editing, setEditing] = useState<ExtendedMasterDataRow | null>(null);
  const [chequeStatus, setChequeStatus] = useState("Pending");
  const [chequeDate, setChequeDate] = useState("");
  const [policyStatus, setPolicyStatus] = useState("Pending");
  const [policyNumber, setPolicyNumber] = useState("");
  const [trackingNo, setTrackingNo] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      const pStatus = (r.policy_issuance_status ?? "Pending").toLowerCase();
      if (issuanceTab === "issued" && pStatus !== "issued") return false;
      if (issuanceTab === "pending" && pStatus === "issued") return false;
      if (!q) return true;
      return (
        r.registration_no.toLowerCase().includes(q) ||
        (r.owner_name ?? "").toLowerCase().includes(q) ||
        (r.policy_number ?? "").toLowerCase().includes(q) ||
        (r.tracking_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, issuanceTab, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  function openEdit(r: ExtendedMasterDataRow) {
    setEditing(r);
    setChequeStatus(r.cheque_status || "Pending");
    setChequeDate(r.cheque_received_date ?? "");
    setPolicyStatus(r.policy_issuance_status || "Pending");
    setPolicyNumber(r.policy_number ?? "");
    setTrackingNo(r.tracking_number ?? "");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    const res = await updateConvertedIssuance({
      id: editing.id,
      cheque_status: chequeStatus,
      cheque_received_date: chequeDate || null,
      policy_issuance_status: policyStatus,
      tracking_number: trackingNo,
      policy_number: policyNumber,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to update issuance.", "error");
      return;
    }
    setRows((prev) =>
      prev.map((item) =>
        item.id === editing.id
          ? {
              ...item,
              cheque_status: chequeStatus,
              cheque_received_date: chequeDate || null,
              policy_issuance_status: policyStatus,
              tracking_number: trackingNo || null,
              policy_number: policyNumber || item.policy_number,
            }
          : item,
      ),
    );
    toast(res.message ?? "Updated.");
    setEditing(null);
  }

  function handleExport() {
    const ws = XLSX.utils.json_to_sheet(filtered);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ConvertedLeads");
    XLSX.writeFile(wb, `converted-leads-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <Card>
      <CardHeader
        title={
          <div>
            <span>Converted Leads &amp; Policy Issuance</span>
            <p className="mt-0.5 text-xs font-normal text-ink-muted">
              Track payment/cheque receipt, policy issuance status, and courier tracking numbers.
            </p>
          </div>
        }
        action={
          <Button type="button" variant="secondary" className="h-9 px-3 text-xs" onClick={handleExport}>
            <Download size={14} />
            Export Excel
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
        <div className="flex items-center gap-1.5">
          {(["all", "issued", "pending"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setIssuanceTab(t)}
              className={cn(
                "rounded-control px-3 py-1.5 text-xs font-medium capitalize transition-colors",
                issuanceTab === t ? "bg-accent text-ink font-semibold" : "text-ink-muted hover:bg-surface-muted hover:text-ink",
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="relative w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reg no, owner, tracking…"
            className={cn(CONTROL, "h-9 pl-8 text-xs")}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
              <th className="py-2.5 pr-4 font-medium">Reg. No</th>
              <th className="py-2.5 pr-4 font-medium">Owner</th>
              <th className="py-2.5 pr-4 font-medium">Cheque Status</th>
              <th className="py-2.5 pr-4 font-medium">Cheque Date</th>
              <th className="py-2.5 pr-4 font-medium">Policy Status</th>
              <th className="py-2.5 pr-4 font-medium">Policy No</th>
              <th className="py-2.5 pr-4 font-medium">Tracking No</th>
              <th className="py-2.5 pr-4 font-medium text-right">Final Premium</th>
              <th className="py-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider/60">
            {paged.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-ink-muted">
                  No converted leads yet. Mark a lead as &ldquo;Converted&rdquo; from the Leads Desk to track issuance here.
                </td>
              </tr>
            ) : (
              paged.map((r) => (
                <tr key={r.id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                  <td className="py-2.5 pr-4 font-mono font-bold text-ink">{r.registration_no}</td>
                  <td className="py-2.5 pr-4 font-medium text-ink">{r.owner_name || "—"}</td>
                  <td className="py-2.5 pr-4">
                    <Chip tone={r.cheque_status === "RECEIVED" ? "positive" : "warning"}>
                      {r.cheque_status || "Pending"}
                    </Chip>
                  </td>
                  <td className="py-2.5 pr-4 tabular-nums text-ink-muted">
                    {r.cheque_received_date ? formatDate(r.cheque_received_date) : "—"}
                  </td>
                  <td className="py-2.5 pr-4">
                    <Chip tone={r.policy_issuance_status === "Issued" ? "positive" : "neutral"}>
                      {r.policy_issuance_status || "Pending"}
                    </Chip>
                  </td>
                  <td className="py-2.5 pr-4 tabular-nums text-ink">{r.policy_number || "—"}</td>
                  <td className="py-2.5 pr-4 font-mono text-ink-muted">{r.tracking_number || "—"}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums font-semibold text-ink">
                    {r.final_premium !== null && r.final_premium !== undefined ? formatINR(r.final_premium) : "—"}
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      {typeof (r.extra_data as Record<string, unknown> | null)?.kyc_document_path === "string" && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await getLeadKycUrl(r.id);
                            if (!res.ok || !res.url) {
                              toast(res.error ?? "Could not open KYC document.", "error");
                              return;
                            }
                            window.open(res.url, "_blank", "noopener,noreferrer");
                          }}
                          title="View KYC document"
                          className="inline-flex h-7 items-center gap-1 rounded-control border border-divider px-2 text-[11px] font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <ExternalLink size={12} />
                          KYC
                        </button>
                      )}
                      {r.linked_policy_id && (
                        <Link
                          href={`/policies/${r.linked_policy_id}`}
                          title="View synced policy"
                          className="inline-flex h-7 items-center gap-1 rounded-control border border-divider px-2 text-[11px] font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <ExternalLink size={12} />
                          Policy
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        title="Update issuance"
                      >
                        <Pencil size={14} />
                      </button>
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

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">
                Update Issuance · {editing.registration_no}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Cheque / Payment Status</span>
                  <CustomSelect
                    value={chequeStatus}
                    onChange={setChequeStatus}
                    options={[
                      { value: "Pending", label: "Pending" },
                      { value: "RECEIVED", label: "RECEIVED" },
                    ]}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Cheque Received Date</span>
                  <DatePicker
                    value={chequeDate}
                    onChange={setChequeDate}
                    placeholder="Select date"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Policy Issuance Status</span>
                  <CustomSelect
                    value={policyStatus}
                    onChange={setPolicyStatus}
                    options={[
                      { value: "Pending", label: "Pending" },
                      { value: "Issued", label: "Issued" },
                    ]}
                  />
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Policy Number</span>
                  <input
                    type="text"
                    value={policyNumber}
                    onChange={(e) => setPolicyNumber(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Courier Tracking Number</span>
                  <input
                    type="text"
                    value={trackingNo}
                    onChange={(e) => setTrackingNo(e.target.value)}
                    placeholder="Optional tracking ID"
                    className={cn(CONTROL, "h-9 font-mono")}
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  Save issuance
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Card>
  );
}
