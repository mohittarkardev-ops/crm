import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { PostageDispatchRow } from "@/lib/dispatch-constants";

function fmtDateShort(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

/**
 * Generates an A4 2x4 (8 labels per page) India Post Speed Post / Registered Post address label sheet.
 */
export function generateDispatchLabelsPdf(items: PostageDispatchRow[]) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 8;
  const marginY = 8;
  const gapX = 4;
  const gapY = 4;
  const cols = 2;
  const rows = 4;
  const labelW = (pageW - marginX * 2 - gapX) / cols;
  const labelH = (pageH - marginY * 2 - gapY * (rows - 1)) / rows;

  items.forEach((item, idx) => {
    if (idx > 0 && idx % 8 === 0) doc.addPage();
    const slot = idx % 8;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (labelW + gapX);
    const y = marginY + row * (labelH + gapY);

    // Outer label box
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.35);
    doc.rect(x, y, labelW, labelH);

    // Top service banner
    doc.setFillColor(31, 73, 125);
    doc.rect(x, y, labelW, 7, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(item.service_type.toUpperCase(), x + 3, y + 4.7);
    doc.text(item.tracking_code, x + labelW - 3, y + 4.7, { align: "right" });

    // TO section
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text("TO:", x + 3, y + 12);

    doc.setFontSize(9.5);
    doc.text(item.recipient_name.toUpperCase().slice(0, 34), x + 10, y + 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const addrLines = doc.splitTextToSize(
      [
        item.shipping_address || "ADDRESS PENDING CONFIRMATION",
        [item.shipping_city, item.shipping_state].filter(Boolean).join(", "),
      ]
        .filter(Boolean)
        .join("\n"),
      labelW - 6,
    );
    doc.text(addrLines.slice(0, 4), x + 3, y + 17);

    // Pincode & Mobile highlight
    const metaY = y + 39;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(`PIN: ${item.shipping_pincode || "—"}`, x + 3, metaY);
    if (item.recipient_mobile) {
      doc.setFontSize(8);
      doc.text(`MOB: ${item.recipient_mobile}`, x + labelW - 3, metaY, { align: "right" });
    }

    // Divider
    doc.setDrawColor(180, 180, 180);
    doc.line(x + 2, y + 42.5, x + labelW - 2, y + 42.5);

    // Footer: Reg No, Policy No, From
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text(`REG: ${item.registration_no}`, x + 3, y + 47);
    if (item.consignment_no) {
      doc.text(`AWB: ${item.consignment_no}`, x + labelW - 3, y + 47, { align: "right" });
    } else if (item.policy_number) {
      doc.text(`POL: ${item.policy_number.slice(0, 18)}`, x + labelW - 3, y + 47, { align: "right" });
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(75, 85, 99);
    doc.text("FROM: SecureDrive Motor Insurance Desk", x + 3, y + labelH - 3.5);
  });

  doc.save(`IndiaPost-Address-Labels-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Generates a Welcome / Policy Dispatch Cover Letter per selected record with live tracking link.
 */
export function generateCoverLettersPdf(items: PostageDispatchRow[], originUrl: string) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentW = pageW - margin * 2;

  items.forEach((item, idx) => {
    if (idx > 0) doc.addPage();
    let y = 18;

    // Header
    doc.setFillColor(31, 73, 125);
    doc.rect(margin, y, contentW, 14, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("SecureDrive Insurance Services", margin + 5, y + 6.5);
    doc.setFontSize(8.5);
    doc.text("PHYSICAL POLICY KIT & POSTAGE DISPATCH LETTER", margin + 5, y + 11.5);
    doc.text(item.tracking_code, pageW - margin - 5, y + 8.5, { align: "right" });

    y += 22;
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(`Date: ${fmtDateShort(new Date().toISOString())}`, pageW - margin, y, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.text("To,", margin, y);
    y += 5;
    doc.text(item.recipient_name.toUpperCase(), margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    const addr = [
      item.shipping_address || "",
      [item.shipping_city, item.shipping_state, item.shipping_pincode].filter(Boolean).join(", "),
      item.recipient_mobile ? `Mobile: ${item.recipient_mobile}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const addrLines = doc.splitTextToSize(addr, contentW * 0.7);
    doc.text(addrLines, margin, y);
    y += addrLines.length * 4.8 + 8;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(`Subject: Physical Motor Insurance Policy Copy — ${item.registration_no}`, margin, y);
    y += 8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    const intro = doc.splitTextToSize(
      `Dear ${item.recipient_name},\n\nThank you for choosing SecureDrive Insurance Services. Please find enclosed your physical motor insurance policy documents for vehicle registration number ${item.registration_no}.`,
      contentW,
    );
    doc.text(intro, margin, y);
    y += intro.length * 5 + 6;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 2.5, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25 },
      columnStyles: {
        0: { cellWidth: contentW * 0.38, fontStyle: "bold", fillColor: [244, 246, 249] },
        1: { cellWidth: contentW * 0.62 },
      },
      body: [
        ["Vehicle Registration No.", item.registration_no],
        ["Vehicle", item.vehicle_label || "—"],
        ["Insurance Company", item.insurer_name || "—"],
        ["Policy Number", item.policy_number || "—"],
        ["Postage Service", item.service_type],
        ["India Post Consignment No.", item.consignment_no || "Will be updated upon dispatch"],
        ["Tracking Reference", item.tracking_code],
      ],
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
    const trackUrl = `${originUrl}/track/${item.tracking_code}`;

    doc.setFillColor(245, 247, 250);
    doc.setDrawColor(31, 73, 125);
    doc.rect(margin, y, contentW, 18, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(31, 73, 125);
    doc.text("LIVE PARCEL TRACKING LINK", margin + 4, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(8.5);
    doc.text(trackUrl, margin + 4, y + 12.5);

    y += 28;
    doc.setFontSize(9);
    doc.text("Warm regards,", margin, y);
    doc.setFont("helvetica", "bold");
    doc.text("Back Office & Policy Dispatch Team · SecureDrive", margin, y + 5.5);
  });

  doc.save(`Policy-Cover-Letters-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Generates an India Post Dispatch Manifest / Handover Register for back-office & post-office sign-off.
 */
export function generateDispatchManifestPdf(items: PostageDispatchRow[]) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = 12;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("INDIA POST DISPATCH MANIFEST / HANDOVER REGISTER", margin, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    `Generated: ${fmtDateShort(new Date().toISOString())} · Total Articles: ${items.length}`,
    margin,
    20,
  );

  autoTable(doc, {
    startY: 24,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 2, textColor: [0, 0, 0], lineColor: [60, 60, 60], lineWidth: 0.2 },
    headStyles: { fillColor: [31, 73, 125], textColor: [255, 255, 255], fontStyle: "bold" },
    head: [["#", "Track Code", "Consignment / AWB", "Reg. No", "Recipient & Destination", "Pincode", "Service Type", "Remarks / Sign"]],
    body: items.map((item, i) => [
      String(i + 1),
      item.tracking_code,
      item.consignment_no || "—",
      item.registration_no,
      `${item.recipient_name}${item.shipping_city ? ` (${item.shipping_city})` : ""}`,
      item.shipping_pincode || "—",
      item.service_type,
      "",
    ]),
  });

  doc.save(`IndiaPost-Dispatch-Manifest-${new Date().toISOString().slice(0, 10)}.pdf`);
}
