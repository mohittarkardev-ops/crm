import Link from "next/link";
import { CheckCircle2, Clock, MapPin, PackageCheck, Printer, ShieldCheck, Truck, ExternalLink } from "lucide-react";
import {
  CUSTOMER_STAGE_LABELS,
  getPublicDispatchByCode,
  type DispatchStatus,
} from "@/lib/data/dispatch";

function customerNote(note?: string | null, status?: string): string | null {
  if (!note) return null;
  if (/auto-queued when|\/claim|\(CLM-/i.test(note)) {
    return "Your policy kit has been queued for printing & dispatch.";
  }
  if (/linked via fast barcode scan/i.test(note)) {
    return "Dispatched via India Post.";
  }
  if (status === "printed" && /address label \/ cover letter printed/i.test(note)) {
    return "Policy documents and shipping label printed.";
  }
  return note;
}

const ORDERED_STAGES: { key: DispatchStatus; label: string }[] = [
  { key: "pending_print", label: "Queued for Print" },
  { key: "printed", label: "Printed" },
  { key: "packed", label: "Packed" },
  { key: "dispatched", label: "Dispatched" },
  { key: "in_transit", label: "In Transit" },
  { key: "delivered", label: "Delivered" },
];

function fmtTimestamp(iso?: string | null): string {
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

export default async function PublicTrackingPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const { item, missingTable } = await getPublicDispatchByCode(code);

  if (missingTable || !item) {
    return (
      <main className="min-h-screen bg-neutral-50 px-4 py-12 text-neutral-900">
        <div className="mx-auto max-w-lg rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-600">
            <PackageCheck size={22} />
          </div>
          <h1 className="text-lg font-bold">Tracking Reference Not Found</h1>
          <p className="mt-2 text-sm text-neutral-600">
            We couldn&apos;t find a postage dispatch matching <span className="font-mono font-semibold">{code}</span>.
            Please verify the tracking code or India Post consignment number with your advisor.
          </p>
        </div>
      </main>
    );
  }

  const currentIdx = ORDERED_STAGES.findIndex((s) => s.key === item.dispatch_status);
  const isReturned = item.dispatch_status === "returned";

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-neutral-900">
      <div className="mx-auto max-w-2xl space-y-5">
        {/* Brand Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-6 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1f497d] text-white">
              <ShieldCheck size={20} />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight">SecureDrive Policy Dispatch</p>
              <p className="text-xs text-neutral-500">Live Physical Policy &amp; Postage Tracking</p>
            </div>
          </div>
          <span className="rounded-full bg-neutral-100 px-3 py-1 font-mono text-xs font-semibold text-neutral-800">
            {item.tracking_code}
          </span>
        </div>

        {/* Status Card */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-100 pb-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Current Status</p>
              <h1 className="mt-1 text-xl font-bold text-neutral-900">
                {CUSTOMER_STAGE_LABELS[item.dispatch_status] || item.dispatch_status}
              </h1>
              <p className="mt-1 text-xs text-neutral-500">Last updated: {fmtTimestamp(item.updated_at)}</p>
            </div>

            {item.consignment_no && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-right">
                <p className="text-[11px] font-medium text-blue-800">{item.service_type}</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-blue-950">{item.consignment_no}</p>
                {item.service_type.toLowerCase().includes("india post") && (
                  <Link
                    href="https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    Track on India Post
                    <ExternalLink size={11} />
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Progress Stepper */}
          {!isReturned && (
            <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {ORDERED_STAGES.map((st, idx) => {
                const reached = currentIdx >= idx;
                return (
                  <div key={st.key} className="flex flex-col items-center text-center">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold ${
                        reached
                          ? "border-[#1f497d] bg-[#1f497d] text-white"
                          : "border-neutral-200 bg-neutral-50 text-neutral-400"
                      }`}
                    >
                      {reached ? <CheckCircle2 size={15} /> : idx + 1}
                    </div>
                    <span className={`mt-1.5 text-[11px] leading-tight ${reached ? "font-semibold text-neutral-900" : "text-neutral-400"}`}>
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Article Details */}
          <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl bg-neutral-50 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-neutral-500">Recipient</span>
              <p className="mt-0.5 font-semibold text-neutral-900">{item.recipient_name}</p>
            </div>
            <div>
              <span className="text-neutral-500">Vehicle Registration</span>
              <p className="mt-0.5 font-mono font-bold text-neutral-900">{item.registration_no}</p>
            </div>
            <div>
              <span className="text-neutral-500">Policy &amp; Insurer</span>
              <p className="mt-0.5 font-medium text-neutral-900">
                {[item.insurer_name, item.policy_number].filter(Boolean).join(" · ") || "—"}
              </p>
            </div>
            <div>
              <span className="text-neutral-500">Delivery Destination</span>
              <p className="mt-0.5 flex items-center gap-1.5 font-medium text-neutral-900">
                <MapPin size={12} className="shrink-0 text-neutral-500" />
                <span>{[item.shipping_city, item.shipping_state, item.shipping_pincode].filter(Boolean).join(", ") || "On file"}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Timeline */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-neutral-900">
            <Truck size={16} />
            Dispatch Timeline
          </h2>
          {Array.isArray(item.status_history) && item.status_history.length > 0 ? (
            <div className="space-y-4">
              {[...item.status_history].reverse().map((ev, i) => {
                const displayLabel =
                  CUSTOMER_STAGE_LABELS[ev.status as DispatchStatus] || ev.label;
                const cleanNote = customerNote(ev.note, ev.status);
                return (
                  <div key={`${ev.timestamp}-${i}`} className="flex gap-3">
                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-700">
                      {ev.status === "printed" ? <Printer size={12} /> : <Clock size={12} />}
                    </div>
                    <div className="min-w-0 flex-1 border-b border-neutral-100 pb-3 last:border-b-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-neutral-900">{displayLabel}</span>
                        <span className="text-[11px] text-neutral-500 tabular-nums">{fmtTimestamp(ev.timestamp)}</span>
                      </div>
                      {cleanNote && <p className="mt-0.5 text-xs text-neutral-600">{cleanNote}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-neutral-500">Queued for printing and dispatch.</p>
          )}
        </div>
      </div>
    </main>
  );
}
