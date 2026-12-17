"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  FileCheck2,
  FileWarning,
  Printer,
  Search,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { CONTROL } from "@/components/ui/field";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import {
  markBackOfficePolicyPrinted,
  uploadBackOfficePolicyDocument,
} from "@/lib/actions/back-office";
import type { BackOfficeClaimRow } from "@/lib/back-office-constants";
import { cn } from "@/lib/cn";
import { DISPATCH_STATUS_LABELS, type DispatchStatus } from "@/lib/dispatch-constants";
import { formatDate, formatINR } from "@/lib/format";
import type { VehicleCategory } from "@/lib/vehicle-catalog";

const CATEGORY_META: Record<VehicleCategory, { title: string; subtitle: string }> = {
  "2W": { title: "2W · Two-Wheeler", subtitle: "Scooters & motorcycles" },
  "4W": { title: "4W · Four-Wheeler", subtitle: "Private cars & SUVs" },
  CW: { title: "CW · Commercial", subtitle: "Goods & passenger vehicles" },
};

function paymentTone(s: BackOfficeClaimRow["payment_status"]): "positive" | "warning" | "negative" {
  if (s === "approved") return "positive";
  if (s === "rejected") return "negative";
  return "warning";
}

function dispatchTone(s: DispatchStatus | null): "neutral" | "accent" | "positive" | "warning" | "negative" {
  switch (s) {
    case "delivered":
      return "positive";
    case "dispatched":
    case "in_transit":
      return "accent";
    case "printed":
    case "packed":
      return "warning";
    case "returned":
      return "negative";
    default:
      return "neutral";
  }
}

export function BackOfficeClient({
  initialRows,
  allowedCategories,
  canUploadDoc,
  canViewDispatch,
}: {
  initialRows: BackOfficeClaimRow[];
  allowedCategories: VehicleCategory[];
  canUploadDoc: boolean;
  canViewDispatch: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<BackOfficeClaimRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const [categoryFilter, setCategoryFilter] = useState<"all" | VehicleCategory>("all");
  const [paymentTab, setPaymentTab] = useState<"all" | "approved" | "pending" | "rejected">("all");
  const [printFilter, setPrintFilter] = useState<"all" | "to_print" | "printed_done">("all");
  const [docFilter, setDocFilter] = useState<"all" | "ready_doc" | "missing_doc">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [busy, setBusy] = useState(false);

  const [uploadRow, setUploadRow] = useState<BackOfficeClaimRow | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);

  useEffect(() => {
    setPage(1);
  }, [categoryFilter, paymentTab, printFilter, docFilter, query]);

  const categoryStats = useMemo(() => {
    const empty = () => ({
      total: 0,
      toPrintApproved: 0,
      toPrintPending: 0,
      printed: 0,
      missingDoc: 0,
    });
    const map: Record<"all" | VehicleCategory, ReturnType<typeof empty>> = {
      all: empty(),
      "2W": empty(),
      "4W": empty(),
      CW: empty(),
    };
    for (const r of rows) {
      const targets: ("all" | VehicleCategory)[] = r.vehicle_category ? ["all", r.vehicle_category] : ["all"];
      const isPendingPrint = !r.dispatch_status || r.dispatch_status === "pending_print";
      for (const t of targets) {
        const b = map[t];
        b.total += 1;
        if (isPendingPrint && r.payment_status === "approved") b.toPrintApproved += 1;
        if (isPendingPrint && r.payment_status === "pending") b.toPrintPending += 1;
        if (r.dispatch_status && r.dispatch_status !== "pending_print" && r.dispatch_status !== "returned") {
          b.printed += 1;
        }
        if (!r.has_policy_doc) b.missingDoc += 1;
      }
    }
    return map;
  }, [rows]);

  const categoryRows = useMemo(
    () => (categoryFilter === "all" ? rows : rows.filter((r) => r.vehicle_category === categoryFilter)),
    [rows, categoryFilter],
  );

  const paymentCounts = useMemo(() => {
    const m = { all: categoryRows.length, approved: 0, pending: 0, rejected: 0 };
    for (const r of categoryRows) {
      m[r.payment_status] += 1;
    }
    return m;
  }, [categoryRows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categoryRows.filter((r) => {
      if (paymentTab !== "all" && r.payment_status !== paymentTab) return false;
      const isPendingPrint = !r.dispatch_status || r.dispatch_status === "pending_print";
      if (printFilter === "to_print" && !isPendingPrint) return false;
      if (printFilter === "printed_done" && isPendingPrint) return false;
      if (docFilter === "ready_doc" && !r.has_policy_doc) return false;
      if (docFilter === "missing_doc" && r.has_policy_doc) return false;
      if (!q) return true;
      return (
        r.vehicle_reg_no.toLowerCase().includes(q) ||
        r.claim_ref.toLowerCase().includes(q) ||
        (r.policy_number ?? "").toLowerCase().includes(q) ||
        (r.insurer_name ?? "").toLowerCase().includes(q) ||
        (r.customer_name ?? "").toLowerCase().includes(q) ||
        (r.customer_mobile ?? "").toLowerCase().includes(q) ||
        r.employee_name.toLowerCase().includes(q) ||
        (r.payment_mode ?? "").toLowerCase().includes(q)
      );
    });
  }, [categoryRows, paymentTab, printFilter, docFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadRow || !docFile) {
      toast("Select a PDF, JPG, PNG, or WebP policy document.", "error");
      return;
    }
    setBusy(true);
    const fd = new FormData();
    fd.set("claim_id", uploadRow.claim_id);
    fd.set("document", docFile);
    const res = await uploadBackOfficePolicyDocument(fd);
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to upload policy document.", "error");
      return;
    }
    toast(res.message ?? "Policy document uploaded.");
    setUploadRow(null);
    setDocFile(null);
    router.refresh();
  }

  async function handleMarkPrinted(r: BackOfficeClaimRow) {
    setBusy(true);
    const res = await markBackOfficePolicyPrinted(r.claim_id);
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Could not mark policy printed.", "error");
      return;
    }
    toast(res.message ?? "Marked as Printed.");
    router.refresh();
  }

  if (allowedCategories.length === 0) {
    return (
      <Card>
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <ShieldAlert size={28} className="mb-2 text-warning" />
          <h2 className="text-sm font-semibold text-ink">No Vehicle Category Usage Assigned</h2>
          <p className="mt-1 max-w-md text-xs text-ink-muted">
            Ask an administrator in Settings → Staff &amp; Roles to grant 2W, 4W, or CW Back Office permissions to
            view payment status and printable policy documents.
          </p>
        </div>
      </Card>
    );
  }

  const cardKeys: ("all" | VehicleCategory)[] =
    allowedCategories.length > 1 ? ["all", ...allowedCategories] : allowedCategories;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Back Office · Policy Print &amp; Payment Desk</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Payment verification status &amp; CSE policy documents scoped to your permitted categories (
                {allowedCategories.join(", ")}). Open / print the actual policy copy or upload missing docs for non-Online payments.
              </p>
            </div>
          }
          action={
            canViewDispatch ? (
              <Link
                href="/dispatch"
                className="inline-flex h-9 items-center gap-1.5 rounded-control border border-divider bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                <Printer size={14} />
                Printing &amp; Dispatch
              </Link>
            ) : undefined
          }
        />

        {/* 2W / 4W / CW Permitted Category Breakdown */}
        <div
          className={cn(
            "mb-4 grid gap-3",
            cardKeys.length === 1
              ? "grid-cols-1 max-w-sm"
              : cardKeys.length === 2
                ? "grid-cols-2"
                : cardKeys.length === 3
                  ? "grid-cols-1 sm:grid-cols-3"
                  : "grid-cols-2 lg:grid-cols-4",
          )}
        >
          {cardKeys.map((key) => {
            const st = categoryStats[key];
            const active = categoryFilter === key;
            const meta =
              key === "all"
                ? { title: `All Permitted (${allowedCategories.join(" / ")})`, subtitle: "Combined print & doc queue" }
                : CATEGORY_META[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(active && key !== "all" ? "all" : key)}
                className={cn(
                  "rounded-control border p-3 text-left transition-colors",
                  active
                    ? "border-ink bg-surface-muted/70 shadow-sm"
                    : "border-divider bg-surface hover:bg-surface-muted/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{meta.title}</span>
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink">
                    {st.total}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-ink-muted">{meta.subtitle}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-semibold tabular-nums",
                      st.toPrintApproved > 0 ? "bg-accent text-ink" : "bg-surface-muted text-ink-muted",
                    )}
                  >
                    {st.toPrintApproved} Ready to Print
                  </span>
                  <span className="rounded bg-surface-muted px-1.5 py-0.5 tabular-nums text-ink-muted">
                    {st.toPrintPending} Pending Pay
                  </span>
                  {st.missingDoc > 0 && (
                    <span className="rounded bg-negative/10 px-1.5 py-0.5 font-medium tabular-nums text-negative">
                      {st.missingDoc} Missing Doc
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Payment Status Tabs */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-divider pb-3">
          {(
            [
              { key: "all", label: "All Claims" },
              { key: "approved", label: "Approved Payment" },
              { key: "pending", label: "Pending Payment" },
              { key: "rejected", label: "Rejected" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setPaymentTab(t.key)}
              className={cn(
                "rounded-control px-3 py-1.5 text-xs font-medium transition-colors",
                paymentTab === t.key
                  ? "bg-accent text-ink font-semibold"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink",
              )}
            >
              {t.label}
              <span className="ml-1.5 rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                {paymentCounts[t.key]}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Filters */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative w-72">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Reg no, claim ref, customer, CSE, mode…"
              className={cn(CONTROL, "h-9 pl-8 text-xs")}
            />
          </div>

          <div className="w-44">
            <CustomSelect
              value={printFilter}
              onChange={(v) => setPrintFilter(v as "all" | "to_print" | "printed_done")}
              options={[
                { value: "all", label: "All Print Status" },
                { value: "to_print", label: "Pending Print" },
                { value: "printed_done", label: "Printed & Beyond" },
              ]}
              className="h-9 text-xs"
            />
          </div>

          <div className="w-48">
            <CustomSelect
              value={docFilter}
              onChange={(v) => setDocFilter(v as "all" | "ready_doc" | "missing_doc")}
              options={[
                { value: "all", label: "All Policy Docs" },
                { value: "ready_doc", label: "Doc Ready to Print" },
                { value: "missing_doc", label: "Missing Policy Doc" },
              ]}
              className="h-9 text-xs"
            />
          </div>
        </div>

        {/* Back-Office Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
                <th className="py-2.5 pr-4 font-medium">Claim Ref &amp; Date</th>
                <th className="py-2.5 pr-4 font-medium">Vehicle &amp; Cat</th>
                <th className="py-2.5 pr-4 font-medium">Customer &amp; CSE</th>
                <th className="py-2.5 pr-4 font-medium">Payment Status &amp; Details</th>
                <th className="py-2.5 pr-4 font-medium">Print Queue Status</th>
                <th className="py-2.5 pr-4 font-medium">Policy Print Document</th>
                <th className="py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-muted">
                    No claims match your permitted categories and filters.
                  </td>
                </tr>
              ) : (
                paged.map((r) => {
                  const canBackOfficeUpload =
                    canUploadDoc && (!r.has_policy_doc || (r.payment_mode && r.payment_mode !== "Online"));
                  return (
                    <tr key={r.claim_id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                      <td className="py-2.5 pr-4">
                        <div className="font-mono font-semibold text-ink">{r.claim_ref}</div>
                        <div className="text-[11px] text-ink-muted">{formatDate(r.created_at.slice(0, 10))}</div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-ink">{r.vehicle_reg_no}</span>
                          {r.vehicle_category && (
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                              {r.vehicle_category}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate max-w-[200px]">
                          {[r.vehicle_make, r.vehicle_model].filter(Boolean).join(" ") ||
                            [r.insurer_name, r.policy_number].filter(Boolean).join(" · ") ||
                            "—"}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-ink">{r.customer_name || "—"}</div>
                        <div className="text-[11px] text-ink-muted">
                          CSE: {r.employee_name}
                          {r.customer_mobile ? ` · ${r.customer_mobile}` : ""}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-1.5">
                          <Chip tone={paymentTone(r.payment_status)}>
                            {r.payment_status.charAt(0).toUpperCase() + r.payment_status.slice(1)}
                          </Chip>
                          {r.payment_mode && (
                            <span className="text-[11px] font-semibold text-ink">{r.payment_mode}</span>
                          )}
                        </div>
                        <div className="text-[11px] tabular-nums text-ink-muted">
                          {typeof r.payment_amount === "number" ? formatINR(r.payment_amount) : "—"}
                          {r.payment_date ? ` · ${formatDate(r.payment_date)}` : ""}
                        </div>
                        {r.payment_proof_paths.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {r.payment_proof_paths.map((pf, idx) => (
                              <a
                                key={`${pf.path}-${idx}`}
                                href={`/claims/${r.claim_id}/document?path=${encodeURIComponent(pf.path)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-medium text-ink underline hover:text-accent-strong"
                              >
                                {pf.label}
                              </a>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">
                        {r.dispatch_status ? (
                          <div className="flex flex-col gap-0.5 items-start">
                            <Chip tone={dispatchTone(r.dispatch_status)}>
                              {DISPATCH_STATUS_LABELS[r.dispatch_status] || r.dispatch_status}
                            </Chip>
                            {r.dispatch_tracking_code && (
                              <span className="font-mono text-[10px] text-ink-muted">
                                {r.dispatch_tracking_code}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-ink-muted">Pending Print</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">
                        {r.has_policy_doc ? (
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`/claims/${r.claim_id}/document`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-control border border-divider bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                            >
                              <FileCheck2 size={12} className="text-positive" />
                              View / Print Policy
                            </a>
                            <a
                              href={`/claims/${r.claim_id}/document?download=1`}
                              title="Download policy document"
                              className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                            >
                              <Download size={13} />
                            </a>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11px] text-warning">
                            <FileWarning size={13} />
                            <span>
                              {r.payment_mode && r.payment_mode !== "Online"
                                ? `Not uploaded by CSE (${r.payment_mode})`
                                : "No policy copy"}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canBackOfficeUpload && (
                            <Button
                              type="button"
                              variant={r.has_policy_doc ? "secondary" : "primary"}
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() => {
                                setUploadRow(r);
                                setDocFile(null);
                              }}
                            >
                              <Upload size={12} />
                              {r.has_policy_doc ? "Replace Doc" : "Upload Policy Doc"}
                            </Button>
                          )}
                          {r.has_policy_doc && r.dispatch_status === "pending_print" && (
                            <Button
                              type="button"
                              variant="secondary"
                              className="h-7 px-2.5 text-[11px]"
                              disabled={busy}
                              onClick={() => void handleMarkPrinted(r)}
                            >
                              <CheckCircle2 size={12} />
                              Mark Printed
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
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

      {/* Back-Office Upload Policy Document Modal */}
      {uploadRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Upload Policy Document · {uploadRow.vehicle_reg_no}
                </h3>
                <p className="text-xs text-ink-muted">
                  Attach the issued policy copy for printing ({uploadRow.claim_ref}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUploadRow(null);
                  setDocFile(null);
                }}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mb-3 space-y-1.5 rounded-control border border-divider bg-surface-muted/40 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Category &amp; Claim Status</span>
                <span className="font-medium text-ink">
                  {uploadRow.vehicle_category || "—"} ·{" "}
                  {uploadRow.payment_status.charAt(0).toUpperCase() + uploadRow.payment_status.slice(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Payment Mode</span>
                <span className="font-medium text-ink">
                  {uploadRow.payment_mode || "—"}
                  {typeof uploadRow.payment_amount === "number"
                    ? ` · ${formatINR(uploadRow.payment_amount)}`
                    : ""}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Customer / CSE</span>
                <span className="font-medium text-ink">
                  {uploadRow.customer_name || "—"} ({uploadRow.employee_name})
                </span>
              </div>
              {uploadRow.payment_proof_paths.length > 0 && (
                <div className="flex flex-wrap items-center justify-between border-t border-divider/60 pt-1.5">
                  <span className="text-ink-muted">Payment Proofs</span>
                  <div className="flex flex-wrap gap-2">
                    {uploadRow.payment_proof_paths.map((pf, idx) => (
                      <a
                        key={`${pf.path}-${idx}`}
                        href={`/claims/${uploadRow.claim_id}/document?path=${encodeURIComponent(pf.path)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-ink underline hover:text-accent-strong"
                      >
                        {pf.label}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-3 text-xs">
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-ink-muted">Policy Document (PDF, JPG, PNG, WebP) *</span>
                <input
                  type="file"
                  required
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                  className={cn(CONTROL, "py-1.5 text-xs")}
                />
              </label>

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 px-3"
                  onClick={() => {
                    setUploadRow(null);
                    setDocFile(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy} disabled={!docFile}>
                  <Upload size={14} />
                  {uploadRow.has_policy_doc ? "Replace Policy Doc" : "Upload Policy Doc"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
