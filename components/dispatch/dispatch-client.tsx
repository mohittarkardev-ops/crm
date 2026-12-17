"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  FileWarning,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  Truck,
  Upload,
  X,
} from "lucide-react";
import { BarcodeScannerModal } from "@/components/dispatch/barcode-scanner-modal";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { DatePicker } from "@/components/ui/date-picker";
import { CONTROL } from "@/components/ui/field";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import {
  bulkMarkPrinted,
  bulkUpdateDispatchStatus,
  createManualDispatch,
  updateDispatchAddress,
  updateDispatchTracking,
  uploadDispatchPolicyDocument,
} from "@/lib/actions/dispatch";
import { cn } from "@/lib/cn";
import {
  DISPATCH_STATUS_LABELS,
  getAllowedNextStatuses,
  INDIA_POST_SERVICES,
  type DispatchStatus,
  type PostageDispatchRow,
} from "@/lib/dispatch-constants";
import { playScanBeep } from "@/lib/barcode";
import { todayIST } from "@/lib/dates";
import { formatDate, formatINR } from "@/lib/format";
import {
  generateCoverLettersPdf,
  generateDispatchLabelsPdf,
  generateDispatchManifestPdf,
} from "@/lib/pdf/dispatch-pdf";
import type { VehicleCategory } from "@/lib/vehicle-catalog";

const STAGE_TABS: { key: "all" | DispatchStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending_print", label: "Pending Print" },
  { key: "printed", label: "Printed" },
  { key: "packed", label: "Packed" },
  { key: "dispatched", label: "Dispatched" },
  { key: "in_transit", label: "In Transit" },
  { key: "delivered", label: "Delivered" },
  { key: "returned", label: "Returned" },
];

function statusTone(s: DispatchStatus): "neutral" | "accent" | "positive" | "warning" | "negative" {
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

function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(d);
}

function claimStatusTone(s?: string | null): "neutral" | "positive" | "warning" | "negative" {
  switch ((s ?? "").toLowerCase()) {
    case "approved":
      return "positive";
    case "pending":
      return "warning";
    case "rejected":
      return "negative";
    default:
      return "neutral";
  }
}

export function DispatchClient({
  initialRows,
  canUploadDoc = true,
  canViewPaymentAmount = true,
}: {
  initialRows: PostageDispatchRow[];
  canUploadDoc?: boolean;
  canViewPaymentAmount?: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<PostageDispatchRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const [categoryFilter, setCategoryFilter] = useState<"all" | VehicleCategory>("all");
  const [stageTab, setStageTab] = useState<"all" | DispatchStatus>("all");
  const [serviceFilter, setServiceFilter] = useState("");
  const [docFilter, setDocFilter] = useState<"all" | "ready_doc" | "missing_doc">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Back-office Policy Document Upload modal state
  const [docUploadRow, setDocUploadRow] = useState<PostageDispatchRow | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);

  // Fast Barcode Scan state (Handheld USB/BT scanner + Integrated Camera)
  const scanInputRef = useRef<HTMLInputElement>(null);
  const [scanInput, setScanInput] = useState("");
  const [activeScanRow, setActiveScanRow] = useState<PostageDispatchRow | null>(null);
  const [scannerMode, setScannerMode] = useState<"bar" | "awb" | null>(null);

  // Address modal state
  const [addrRow, setAddrRow] = useState<PostageDispatchRow | null>(null);
  const [recName, setRecName] = useState("");
  const [recMobile, setRecMobile] = useState("");
  const [shipAddr, setShipAddr] = useState("");
  const [shipCity, setShipCity] = useState("");
  const [shipState, setShipState] = useState("");
  const [shipPin, setShipPin] = useState("");

  // Tracking modal state
  const [trackRow, setTrackRow] = useState<PostageDispatchRow | null>(null);
  const [dispStatus, setDispStatus] = useState<DispatchStatus>("dispatched");
  const [servType, setServType] = useState<string>("India Post - Speed Post");
  const [consignNo, setConsignNo] = useState("");
  const [eventDate, setEventDate] = useState(todayIST());
  const [dispRemarks, setDispRemarks] = useState("");

  // Manual dispatch modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newReg, setNewReg] = useState("");
  const [newName, setNewName] = useState("");
  const [newMobile, setNewMobile] = useState("");
  const [newAddr, setNewAddr] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newState, setNewState] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newPolicyNo, setNewPolicyNo] = useState("");
  const [newInsurer, setNewInsurer] = useState("");
  const [newService, setNewService] = useState<string>("India Post - Speed Post");

  useEffect(() => {
    setPage(1);
  }, [categoryFilter, stageTab, serviceFilter, docFilter, query]);

  const categoryStats = useMemo(() => {
    const emptyBucket = () => ({
      total: 0,
      pending_print: 0,
      printed_or_packed: 0,
      dispatched: 0,
      missing_doc: 0,
    });
    const map: Record<"all" | VehicleCategory, ReturnType<typeof emptyBucket>> = {
      all: emptyBucket(),
      "2W": emptyBucket(),
      "4W": emptyBucket(),
      CW: emptyBucket(),
    };
    for (const r of rows) {
      const cat = r.vehicle_category;
      const targets: ("all" | VehicleCategory)[] = cat ? ["all", cat] : ["all"];
      for (const k of targets) {
        const b = map[k];
        b.total += 1;
        if (r.dispatch_status === "pending_print") b.pending_print += 1;
        if (r.dispatch_status === "printed" || r.dispatch_status === "packed") b.printed_or_packed += 1;
        if (
          r.dispatch_status === "dispatched" ||
          r.dispatch_status === "in_transit" ||
          r.dispatch_status === "delivered"
        ) {
          b.dispatched += 1;
        }
        if (!r.has_policy_doc) b.missing_doc += 1;
      }
    }
    return map;
  }, [rows]);

  const categoryRows = useMemo(
    () => (categoryFilter === "all" ? rows : rows.filter((r) => r.vehicle_category === categoryFilter)),
    [rows, categoryFilter],
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: categoryRows.length };
    for (const r of categoryRows) {
      map[r.dispatch_status] = (map[r.dispatch_status] || 0) + 1;
    }
    return map;
  }, [categoryRows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categoryRows.filter((r) => {
      if (stageTab !== "all" && r.dispatch_status !== stageTab) return false;
      if (serviceFilter && r.service_type !== serviceFilter) return false;
      if (docFilter === "ready_doc" && !r.has_policy_doc) return false;
      if (docFilter === "missing_doc" && r.has_policy_doc) return false;
      if (!q) return true;
      return (
        r.registration_no.toLowerCase().includes(q) ||
        r.tracking_code.toLowerCase().includes(q) ||
        (r.consignment_no ?? "").toLowerCase().includes(q) ||
        r.recipient_name.toLowerCase().includes(q) ||
        (r.recipient_mobile ?? "").toLowerCase().includes(q) ||
        (r.shipping_pincode ?? "").toLowerCase().includes(q) ||
        (r.policy_number ?? "").toLowerCase().includes(q) ||
        (r.payment_mode ?? "").toLowerCase().includes(q)
      );
    });
  }, [categoryRows, stageTab, serviceFilter, docFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const selectedItems = useMemo(
    () => rows.filter((r) => selectedIds.includes(r.id)),
    [rows, selectedIds],
  );

  const allPageSelected = paged.length > 0 && paged.every((r) => selectedIds.includes(r.id));

  function toggleSelectAllPage() {
    if (allPageSelected) {
      const pageSet = new Set(paged.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...paged.map((r) => r.id)])));
    }
  }

  function toggleRow(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handlePrintLabels(items: PostageDispatchRow[], format: "thermal" | "a4" = "thermal") {
    if (items.length === 0) {
      toast("Select at least one dispatch record.", "error");
      return;
    }
    generateDispatchLabelsPdf(items, format);
    const pendingIds = items.filter((i) => i.dispatch_status === "pending_print").map((i) => i.id);
    if (pendingIds.length > 0) {
      const res = await bulkMarkPrinted(pendingIds);
      if (res.ok) {
        toast(res.message ?? "Labels printed.");
        router.refresh();
      }
    } else {
      toast(`Generated address labels PDF for ${items.length} article(s).`);
    }
  }

  function handlePrintCoverLetters(items: PostageDispatchRow[]) {
    if (items.length === 0) {
      toast("Select at least one dispatch record.", "error");
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    generateCoverLettersPdf(items, origin);
    toast(`Generated cover letter PDF for ${items.length} article(s).`);
  }

  function handlePrintManifest(items: PostageDispatchRow[]) {
    const target = items.length > 0 ? items : filtered;
    if (target.length === 0) {
      toast("No dispatch records to include in manifest.", "error");
      return;
    }
    generateDispatchManifestPdf(target);
    toast(`Generated India Post manifest PDF (${target.length} articles).`);
  }

  function openAddressModal(r: PostageDispatchRow) {
    setAddrRow(r);
    setRecName(r.recipient_name || "");
    setRecMobile(r.recipient_mobile || "");
    setShipAddr(r.shipping_address || "");
    setShipCity(r.shipping_city || "");
    setShipState(r.shipping_state || "");
    setShipPin(r.shipping_pincode || "");
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!addrRow) return;
    setBusy(true);
    const res = await updateDispatchAddress({
      id: addrRow.id,
      recipient_name: recName,
      recipient_mobile: recMobile,
      shipping_address: shipAddr,
      shipping_city: shipCity,
      shipping_state: shipState,
      shipping_pincode: shipPin,
      address_confirmed: true,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to update shipping address.", "error");
      return;
    }
    toast(res.message ?? "Shipping address confirmed.");
    setAddrRow(null);
    router.refresh();
  }

  function openTrackingModal(r: PostageDispatchRow) {
    setTrackRow(r);
    const nextMap: Record<DispatchStatus, DispatchStatus> = {
      pending_print: "printed",
      printed: "packed",
      packed: "dispatched",
      dispatched: "in_transit",
      in_transit: "delivered",
      delivered: "delivered",
      returned: "dispatched",
    };
    setDispStatus(nextMap[r.dispatch_status] || r.dispatch_status);
    setServType(r.service_type || "India Post - Speed Post");
    setConsignNo(r.consignment_no || "");
    setEventDate(todayIST());
    setDispRemarks(r.remarks || "");
  }

  async function handleSaveTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!trackRow) return;
    setBusy(true);
    const res = await updateDispatchTracking({
      id: trackRow.id,
      dispatch_status: dispStatus,
      service_type: servType,
      consignment_no: consignNo,
      event_date: eventDate,
      remarks: dispRemarks,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to update dispatch.", "error");
      return;
    }
    toast(res.message ?? "Dispatch updated.");
    setTrackRow(null);
    router.refresh();
  }

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createManualDispatch({
      registration_no: newReg,
      recipient_name: newName,
      recipient_mobile: newMobile,
      shipping_address: newAddr,
      shipping_city: newCity,
      shipping_state: newState,
      shipping_pincode: newPin,
      policy_number: newPolicyNo,
      insurer_name: newInsurer,
      service_type: newService,
    });
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to queue dispatch.", "error");
      return;
    }
    toast(res.message ?? "Queued for printing.");
    setAddOpen(false);
    setNewReg("");
    setNewName("");
    setNewMobile("");
    setNewAddr("");
    setNewCity("");
    setNewState("");
    setNewPin("");
    setNewPolicyNo("");
    setNewInsurer("");
    router.refresh();
  }

  const handleBarcodeScanned = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;

      // Look up whether this barcode matches an existing article (tracking_code, consignment_no, or registration_no)
      const matched = rows.find(
        (r) =>
          r.tracking_code.toUpperCase() === code ||
          (r.consignment_no && r.consignment_no.toUpperCase() === code) ||
          r.registration_no.toUpperCase() === code,
      );

      // 2-Scan Turbo Mode: If an article is already active without a consignment_no,
      // and the scanned code isn't another SD-* tracking label, link it as the India Post AWB & mark Dispatched!
      if (activeScanRow && !activeScanRow.consignment_no && !code.startsWith("SD-") && !matched) {
        setBusy(true);
        const res = await updateDispatchTracking({
          id: activeScanRow.id,
          dispatch_status: "dispatched",
          service_type: activeScanRow.service_type || "India Post - Speed Post",
          consignment_no: code,
          event_date: todayIST(),
          remarks: "Linked via fast barcode scan",
        });
        setBusy(false);
        if (!res.ok) {
          playScanBeep("error");
          toast(res.error ?? "Could not link AWB barcode.", "error");
          return;
        }
        playScanBeep("ok");
        toast(`Linked AWB ${code} to ${activeScanRow.registration_no} & marked Dispatched!`);
        setActiveScanRow(null);
        setScanInput("");
        router.refresh();
        scanInputRef.current?.focus();
        return;
      }

      if (!matched) {
        playScanBeep("error");
        toast(`No dispatch article found matching "${code}".`, "error");
        setScanInput("");
        return;
      }

      playScanBeep("ok");
      setActiveScanRow(matched);
      setScanInput("");
      toast(`Scanned ${matched.registration_no} (${matched.tracking_code}).`);
      scanInputRef.current?.focus();
    },
    [rows, activeScanRow, router],
  );

  async function quickUpdateStatus(row: PostageDispatchRow, nextStatus: DispatchStatus) {
    setBusy(true);
    const res = await updateDispatchTracking({
      id: row.id,
      dispatch_status: nextStatus,
      service_type: row.service_type || "India Post - Speed Post",
      consignment_no: row.consignment_no || undefined,
      event_date: todayIST(),
    });
    setBusy(false);
    if (!res.ok) {
      playScanBeep("error");
      toast(res.error ?? "Could not update status.", "error");
      return;
    }
    playScanBeep("ok");
    toast(`${row.registration_no} marked ${DISPATCH_STATUS_LABELS[nextStatus]}.`);
    setActiveScanRow(null);
    router.refresh();
  }

  function copyTrackingLink(r: PostageDispatchRow) {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/track/${r.tracking_code}`;
    navigator.clipboard.writeText(url);
    toast(`Tracking link copied (${r.tracking_code}).`);
  }

  function getWhatsappUrl(r: PostageDispatchRow): string {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/track/${r.tracking_code}`;
    const text = encodeURIComponent(
      `Hello ${r.recipient_name},\nYour physical policy kit for *${r.registration_no}* (${r.service_type}) has been updated.\n` +
        (r.consignment_no ? `India Post Consignment No: *${r.consignment_no}*\n` : "") +
        `Track live status here: ${url}`,
    );
    const digits = (r.recipient_mobile || "").replace(/\D/g, "").slice(-10);
    return digits.length === 10 ? `https://wa.me/91${digits}?text=${text}` : `https://wa.me/?text=${text}`;
  }

  async function handleUploadPolicyDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!docUploadRow || !docFile) {
      toast("Select a PDF, JPG, PNG, or WebP policy document.", "error");
      return;
    }
    setBusy(true);
    const fd = new FormData();
    fd.set("dispatch_id", docUploadRow.id);
    fd.set("document", docFile);
    const res = await uploadDispatchPolicyDocument(fd);
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Failed to upload policy document.", "error");
      return;
    }
    toast(res.message ?? "Policy document uploaded.");
    setDocUploadRow(null);
    setDocFile(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={
            <div>
              <span>Printing &amp; Postage Dispatch</span>
              <p className="mt-0.5 text-xs font-normal text-ink-muted">
                Auto-queued when telecallers claim vehicles on /claim · India Post Speed Post / Registered Post labels, manifests &amp; live customer tracking.
              </p>
            </div>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                className="h-9 px-3 text-xs"
                onClick={() => handlePrintManifest(selectedItems)}
              >
                <FileText size={14} />
                India Post Manifest
              </Button>
              <Button
                type="button"
                variant="primary"
                className="h-9 px-3.5 text-xs"
                onClick={() => setAddOpen(true)}
              >
                <Plus size={14} />
                Add Dispatch
              </Button>
            </div>
          }
        />

        {/* Fast Barcode Scan Bar (Handheld USB/BT Scanner + Integrated Camera) */}
        <div className="mb-4 rounded-control border border-divider bg-surface-muted/40 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[240px]">
              <ScanBarcode
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                ref={scanInputRef}
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleBarcodeScanned(scanInput);
                  }
                }}
                placeholder={
                  activeScanRow && !activeScanRow.consignment_no
                    ? `Now scan India Post AWB barcode for ${activeScanRow.registration_no} (${activeScanRow.tracking_code})…`
                    : "Scan SecureDrive label, Reg. No, or India Post AWB (handheld scanner + Enter)…"
                }
                className={cn(CONTROL, "h-9 pl-9 font-mono text-xs")}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="h-9 px-3 text-xs"
              onClick={() => void handleBarcodeScanned(scanInput)}
              disabled={!scanInput.trim() || busy}
            >
              Lookup / Apply
            </Button>
            <Button
              type="button"
              variant="primary"
              className="h-9 px-3 text-xs"
              onClick={() => setScannerMode("bar")}
            >
              <Camera size={14} />
              Scan Camera
            </Button>
          </div>

          {activeScanRow && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-control border border-accent-strong/40 bg-accent-soft/40 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={statusTone(activeScanRow.dispatch_status)}>
                  {DISPATCH_STATUS_LABELS[activeScanRow.dispatch_status]}
                </Chip>
                <span className="font-mono font-bold text-ink">{activeScanRow.registration_no}</span>
                <span className="font-mono text-[11px] text-ink-muted">({activeScanRow.tracking_code})</span>
                <span className="text-ink">· {activeScanRow.recipient_name}</span>
                {!activeScanRow.consignment_no && (
                  <span className="rounded bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                    Scan India Post AWB next to auto-dispatch
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {["pending_print", "printed"].includes(activeScanRow.dispatch_status) && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-7 px-2.5 text-[11px]"
                    onClick={() => void quickUpdateStatus(activeScanRow, "packed")}
                    disabled={busy}
                  >
                    Mark Packed
                  </Button>
                )}
                {activeScanRow.dispatch_status === "dispatched" && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-7 px-2.5 text-[11px]"
                    onClick={() => void quickUpdateStatus(activeScanRow, "in_transit")}
                    disabled={busy}
                  >
                    In Transit
                  </Button>
                )}
                {["dispatched", "in_transit"].includes(activeScanRow.dispatch_status) && (
                  <Button
                    type="button"
                    variant="primary"
                    className="h-7 px-2.5 text-[11px]"
                    onClick={() => void quickUpdateStatus(activeScanRow, "delivered")}
                    disabled={busy}
                  >
                    Mark Delivered
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => openTrackingModal(activeScanRow)}
                >
                  Edit Tracking
                </Button>
                <button
                  type="button"
                  onClick={() => setActiveScanRow(null)}
                  className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink"
                  aria-label="Clear active scan"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 2W / 4W / CW Category Print Readiness Overview */}
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(
            [
              { key: "all", title: "All Categories", subtitle: "Complete print queue" },
              { key: "2W", title: "2W · Two-Wheeler", subtitle: "Scooters & bikes" },
              { key: "4W", title: "4W · Four-Wheeler", subtitle: "Private cars" },
              { key: "CW", title: "CW · Commercial", subtitle: "Goods & passenger" },
            ] as const
          ).map((item) => {
            const st = categoryStats[item.key];
            const active = categoryFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategoryFilter(active && item.key !== "all" ? "all" : item.key)}
                className={cn(
                  "rounded-control border p-3 text-left transition-colors",
                  active
                    ? "border-ink bg-surface-muted/70 shadow-sm"
                    : "border-divider bg-surface hover:bg-surface-muted/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{item.title}</span>
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink">
                    {st.total}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-ink-muted">{item.subtitle}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-semibold tabular-nums",
                      st.pending_print > 0
                        ? "bg-accent text-ink"
                        : "bg-surface-muted text-ink-muted",
                    )}
                  >
                    {st.pending_print} Pending Print
                  </span>
                  <span className="rounded bg-surface-muted px-1.5 py-0.5 tabular-nums text-ink-muted">
                    {st.printed_or_packed} Printed/Packed
                  </span>
                  {st.missing_doc > 0 && (
                    <span className="rounded bg-negative/10 px-1.5 py-0.5 font-medium tabular-nums text-negative">
                      {st.missing_doc} No Doc
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Stage Tabs */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-divider pb-3">
          {STAGE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStageTab(t.key)}
              className={cn(
                "rounded-control px-3 py-1.5 text-xs font-medium transition-colors",
                stageTab === t.key
                  ? "bg-accent text-ink font-semibold"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink",
              )}
            >
              {t.label}
              {(counts[t.key] ?? 0) > 0 && (
                <span className="ml-1.5 rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                  {counts[t.key]}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Filters & Bulk Print Toolbar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Reg no, track code, AWB, pincode…"
                className={cn(CONTROL, "h-9 pl-8 text-xs")}
              />
            </div>

            <div className="w-48">
              <CustomSelect
                value={serviceFilter}
                onChange={setServiceFilter}
                options={[
                  { value: "", label: "All postage services" },
                  ...INDIA_POST_SERVICES.map((s) => ({ value: s, label: s })),
                ]}
                className="h-9 text-xs"
              />
            </div>

            <div className="w-44">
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

          {selectedItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-control border border-divider bg-surface-muted/60 px-3 py-1.5">
              <span className="text-xs font-semibold text-ink">{selectedItems.length} selected</span>
              <Button
                type="button"
                variant="primary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => handlePrintLabels(selectedItems, "thermal")}
              >
                <Printer size={12} />
                4×6 Courier Label
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => handlePrintLabels(selectedItems, "a4")}
              >
                <Printer size={12} />
                A4 Label Sheet
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => handlePrintCoverLetters(selectedItems)}
              >
                <FileText size={12} />
                Cover Letters
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const res = await bulkUpdateDispatchStatus(selectedIds, "packed");
                  setBusy(false);
                  if (!res.ok) {
                    toast(res.error ?? "Could not mark packed.", "error");
                    return;
                  }
                  toast(res.message ?? "Marked packed.");
                  setSelectedIds([]);
                  router.refresh();
                }}
              >
                <Package size={12} />
                Mark Packed
              </Button>
            </div>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
                <th className="py-2.5 pr-3">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAllPage}
                    aria-label="Select all on page"
                  />
                </th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium">Track Code</th>
                <th className="py-2.5 pr-4 font-medium">Reg. No &amp; Cat</th>
                <th className="py-2.5 pr-4 font-medium">Payment &amp; Claim Status</th>
                <th className="py-2.5 pr-4 font-medium">Policy Print Doc</th>
                <th className="py-2.5 pr-4 font-medium">Recipient &amp; Shipping Address</th>
                <th className="py-2.5 pr-4 font-medium">Service / AWB</th>
                <th className="py-2.5 pr-4 font-medium">Claimed By</th>
                <th className="py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-ink-muted">
                    No postage dispatch records match this filter. Claims submitted via /claim appear here automatically.
                  </td>
                </tr>
              ) : (
                paged.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                    <td className="py-2.5 pr-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onChange={() => toggleRow(r.id)}
                        aria-label={`Select ${r.registration_no}`}
                      />
                    </td>
                    <td className="py-2.5 pr-4">
                      <Chip tone={statusTone(r.dispatch_status)}>
                        {DISPATCH_STATUS_LABELS[r.dispatch_status] || r.dispatch_status}
                      </Chip>
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-ink">{r.tracking_code}</td>
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-ink">{r.registration_no}</span>
                        {r.vehicle_category && (
                          <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                            {r.vehicle_category}
                          </span>
                        )}
                      </div>
                      {(r.insurer_name || r.policy_number) && (
                        <div className="text-[11px] text-ink-muted truncate max-w-[180px]">
                          {[r.insurer_name, r.policy_number].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      {r.claim_id ? (
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <Chip tone={claimStatusTone(r.claim_status)}>
                              {r.claim_status
                                ? r.claim_status.charAt(0).toUpperCase() + r.claim_status.slice(1)
                                : "Claim"}
                            </Chip>
                            {r.payment_mode && (
                              <span className="text-[11px] font-medium text-ink">{r.payment_mode}</span>
                            )}
                          </div>
                          <div className="text-[11px] tabular-nums text-ink-muted">
                            {canViewPaymentAmount && typeof r.payment_amount === "number"
                              ? `${formatINR(r.payment_amount)}${r.payment_date ? ` · ${formatDate(r.payment_date)}` : ""}`
                              : r.payment_date
                                ? formatDate(r.payment_date)
                                : "—"}
                          </div>
                          {r.payment_proof_paths && r.payment_proof_paths.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
                        </div>
                      ) : (
                        <span className="text-[11px] text-ink-muted">Manual dispatch</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      {r.has_policy_doc ? (
                        <div className="flex items-center gap-1">
                          <a
                            href={`/dispatch/${r.id}/document`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open policy PDF/image for printing"
                            className="inline-flex items-center gap-1 rounded-control border border-divider bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                          >
                            <FileCheck2 size={12} className="text-positive" />
                            View / Print
                          </a>
                          <a
                            href={`/dispatch/${r.id}/document?download=1`}
                            title="Download policy document"
                            className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          >
                            <Download size={12} />
                          </a>
                          {canUploadDoc && (
                            <button
                              type="button"
                              onClick={() => {
                                setDocUploadRow(r);
                                setDocFile(null);
                              }}
                              title="Replace policy document"
                              className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                            >
                              <Upload size={12} />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span
                            title="CSE submitted without policy document"
                            className="inline-flex items-center gap-1 text-[11px] text-warning"
                          >
                            <FileWarning size={12} />
                            Missing
                          </span>
                          {canUploadDoc && (
                            <button
                              type="button"
                              onClick={() => {
                                setDocUploadRow(r);
                                setDocFile(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-control bg-accent px-2 py-1 text-[11px] font-semibold text-ink hover:brightness-95"
                            >
                              <Upload size={11} />
                              Upload Doc
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 max-w-[240px]">
                      <div className="flex flex-col">
                        <span className="inline-flex items-center gap-1.5 font-medium text-ink truncate">
                          {r.recipient_name}
                          {r.address_confirmed && (
                            <span title="Shipping address confirmed">
                              <CheckCircle2 size={12} className="text-positive" />
                            </span>
                          )}
                        </span>
                        <span className="truncate text-[11px] text-ink-muted">
                          {[r.shipping_address, r.shipping_city, r.shipping_state, r.shipping_pincode]
                            .filter(Boolean)
                            .join(", ") || "Address pending confirmation"}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="text-ink-muted">{r.service_type}</div>
                      <div className="font-mono text-[11px] text-ink">
                        {r.consignment_no ? (
                          <span className="font-semibold">{r.consignment_no}</span>
                        ) : (
                          <span className="text-ink-faint">AWB pending</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted">{r.claimed_by_name || "—"}</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openAddressModal(r)}
                          title="Edit / confirm shipping address"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <MapPin size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintLabels([r])}
                          title="Print address label"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <Printer size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openTrackingModal(r)}
                          title="Update dispatch & India Post tracking"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-accent-soft hover:text-ink"
                        >
                          <Truck size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => copyTrackingLink(r)}
                          title="Copy customer tracking link"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <Copy size={14} />
                        </button>
                        <a
                          href={getWhatsappUrl(r)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Share tracking on WhatsApp"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <MessageCircle size={14} />
                        </a>
                        <Link
                          href={`/track/${r.tracking_code}`}
                          target="_blank"
                          title="Open customer tracking page"
                          className="rounded-control p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        >
                          <ExternalLink size={14} />
                        </Link>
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

      {/* Edit / Confirm Shipping Address Modal */}
      {addrRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Shipping Address · {addrRow.registration_no}
                </h3>
                <p className="text-xs text-ink-muted">
                  Auto-pulled from master data / customer profile — confirm or enter a separate delivery address.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddrRow(null)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Recipient Name *</span>
                  <input
                    type="text"
                    required
                    value={recName}
                    onChange={(e) => setRecName(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Mobile</span>
                  <input
                    type="text"
                    value={recMobile}
                    onChange={(e) => setRecMobile(e.target.value)}
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>
                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Shipping Address *</span>
                  <textarea
                    rows={3}
                    required
                    value={shipAddr}
                    onChange={(e) => setShipAddr(e.target.value)}
                    placeholder="House / Flat, Building, Street, Area…"
                    className={cn(CONTROL, "py-2")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">City</span>
                  <input
                    type="text"
                    value={shipCity}
                    onChange={(e) => setShipCity(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">State</span>
                  <input
                    type="text"
                    value={shipState}
                    onChange={(e) => setShipState(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Pincode</span>
                  <input
                    type="text"
                    value={shipPin}
                    onChange={(e) => setShipPin(e.target.value)}
                    className={cn(CONTROL, "h-9 font-mono tabular-nums")}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setAddrRow(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  Confirm &amp; Save Address
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Dispatch & India Post Tracking Modal */}
      {trackRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Dispatch &amp; Tracking · {trackRow.registration_no}
                </h3>
                <p className="font-mono text-[11px] text-ink-muted">{trackRow.tracking_code}</p>
              </div>
              <button
                type="button"
                onClick={() => setTrackRow(null)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveTracking} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Dispatch Status *</span>
                  <CustomSelect
                    value={dispStatus}
                    onChange={(v) => setDispStatus(v as DispatchStatus)}
                    options={getAllowedNextStatuses(trackRow.dispatch_status).map((k) => ({
                      value: k,
                      label: DISPATCH_STATUS_LABELS[k],
                    }))}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Postage Service *</span>
                  <CustomSelect
                    value={servType}
                    onChange={setServType}
                    options={INDIA_POST_SERVICES.map((s) => ({ value: s, label: s }))}
                  />
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">India Post Consignment / AWB No</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={consignNo}
                      onChange={(e) => setConsignNo(e.target.value.toUpperCase())}
                      placeholder="e.g. EG123456789IN"
                      className={cn(CONTROL, "h-9 flex-1 font-mono uppercase")}
                    />
                    <button
                      type="button"
                      onClick={() => setScannerMode("awb")}
                      title="Scan India Post AWB with camera"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-divider bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink"
                    >
                      <Camera size={14} />
                    </button>
                  </div>
                </label>
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Event Date</span>
                  <DatePicker value={eventDate} onChange={setEventDate} />
                </div>
                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Tracking Note / Remarks</span>
                  <textarea
                    rows={2}
                    value={dispRemarks}
                    onChange={(e) => setDispRemarks(e.target.value)}
                    placeholder="Post office branch, handover details, delivery confirmation…"
                    className={cn(CONTROL, "py-2")}
                  />
                </label>
              </div>

              {Array.isArray(trackRow.status_history) && trackRow.status_history.length > 0 && (
                <div className="space-y-1.5 rounded-control border border-divider bg-surface-muted/40 p-2.5">
                  <span className="text-[11px] font-semibold text-ink-muted">Tracking History</span>
                  <div className="max-h-32 space-y-1.5 overflow-y-auto">
                    {[...trackRow.status_history].reverse().map((ev, idx) => (
                      <div key={`${ev.timestamp}-${idx}`} className="rounded bg-surface px-2.5 py-1.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-ink">{ev.label}</span>
                          <span className="text-[10px] text-ink-muted">{fmtDateTime(ev.timestamp)}</span>
                        </div>
                        {ev.note && <p className="mt-0.5 text-ink-muted">{ev.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setTrackRow(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  Update Tracking
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Dispatch Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <div className="flex items-center gap-2">
                <Package size={16} className="text-ink-muted" />
                <h3 className="text-sm font-semibold text-ink">Queue New Postage Article</h3>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateManual} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Registration No *</span>
                  <input
                    type="text"
                    required
                    value={newReg}
                    onChange={(e) => setNewReg(e.target.value.toUpperCase())}
                    placeholder="GJ03AB1234"
                    className={cn(CONTROL, "h-9 font-mono uppercase")}
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Postage Service</span>
                  <CustomSelect
                    value={newService}
                    onChange={setNewService}
                    options={INDIA_POST_SERVICES.map((s) => ({ value: s, label: s }))}
                  />
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Recipient Name *</span>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Mobile</span>
                  <input
                    type="text"
                    value={newMobile}
                    onChange={(e) => setNewMobile(e.target.value)}
                    className={cn(CONTROL, "h-9 tabular-nums")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Policy Number</span>
                  <input
                    type="text"
                    value={newPolicyNo}
                    onChange={(e) => setNewPolicyNo(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Insurer</span>
                  <input
                    type="text"
                    value={newInsurer}
                    onChange={(e) => setNewInsurer(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1 col-span-2">
                  <span className="font-medium text-ink-muted">Shipping Address *</span>
                  <textarea
                    rows={2}
                    required
                    value={newAddr}
                    onChange={(e) => setNewAddr(e.target.value)}
                    className={cn(CONTROL, "py-2")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">City</span>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">State</span>
                  <input
                    type="text"
                    value={newState}
                    onChange={(e) => setNewState(e.target.value)}
                    className={cn(CONTROL, "h-9")}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink-muted">Pincode</span>
                  <input
                    type="text"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    className={cn(CONTROL, "h-9 font-mono tabular-nums")}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-divider pt-3">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy}>
                  Queue for Print
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Back-Office Upload Policy Document Modal */}
      {docUploadRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
            <div className="mb-4 flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Upload Policy Document · {docUploadRow.registration_no}
                </h3>
                <p className="text-xs text-ink-muted">
                  Attach the issued policy copy for printing &amp; customer records.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDocUploadRow(null);
                  setDocFile(null);
                }}
                className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mb-3 rounded-control border border-divider bg-surface-muted/40 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Recipient</span>
                <span className="font-medium text-ink">{docUploadRow.recipient_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Category / Claim Status</span>
                <span className="font-medium text-ink">
                  {docUploadRow.vehicle_category || "—"} ·{" "}
                  {docUploadRow.claim_status
                    ? docUploadRow.claim_status.charAt(0).toUpperCase() + docUploadRow.claim_status.slice(1)
                    : "Manual"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Payment Mode</span>
                <span className="font-medium text-ink">
                  {docUploadRow.payment_mode || "—"}
                  {canViewPaymentAmount && typeof docUploadRow.payment_amount === "number"
                    ? ` · ${formatINR(docUploadRow.payment_amount)}`
                    : ""}
                </span>
              </div>
              {docUploadRow.payment_proof_paths && docUploadRow.payment_proof_paths.length > 0 && (
                <div className="flex flex-wrap items-center justify-between pt-1 border-t border-divider/60">
                  <span className="text-ink-muted">CSE Payment Proof</span>
                  <div className="flex flex-wrap gap-2">
                    {docUploadRow.payment_proof_paths.map((pf, idx) => (
                      <a
                        key={`${pf.path}-${idx}`}
                        href={`/claims/${docUploadRow.claim_id}/document?path=${encodeURIComponent(pf.path)}`}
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

            <form onSubmit={handleUploadPolicyDoc} className="space-y-3 text-xs">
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
                    setDocUploadRow(null);
                    setDocFile(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" className="h-9 px-4" loading={busy} disabled={!docFile}>
                  <Upload size={14} />
                  {docUploadRow.has_policy_doc ? "Replace Policy Doc" : "Upload Policy Doc"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerMode !== null}
        title={scannerMode === "awb" ? "Scan India Post AWB Barcode" : "Scan Dispatch / AWB Barcode"}
        onClose={() => setScannerMode(null)}
        onScan={(decoded) => {
          const mode = scannerMode;
          setScannerMode(null);
          if (mode === "awb") {
            playScanBeep("ok");
            setConsignNo(decoded.toUpperCase());
            toast(`Scanned AWB: ${decoded.toUpperCase()}`);
          } else {
            void handleBarcodeScanned(decoded);
          }
        }}
      />
    </div>
  );
}
