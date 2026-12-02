import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { QuoteBreakdown } from "@/lib/quote-calculator";

export type QuotationPdfPayload = {
  quoteNumber: string;
  version: number;
  dateLabel: string;
  companyName: string;
  bgColor?: string | null;
  textColor?: string | null;
  policyType: string;
  addonPlan?: string | null;
  customerName?: string | null;
  customerMobile?: string | null;
  customerAddress?: string | null;
  registrationNo?: string | null;
  vehicleLabel: string;
  fuelType?: string | null;
  dueDateLabel?: string | null;
  breakdown: QuoteBreakdown;
  coverages: string[];
};

function hexToRgb(hex?: string | null, fallback: [number, number, number] = [28, 28, 28]): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return fallback;
  return [r, g, b];
}

function inr(n: number): string {
  return `Rs. ${Math.round(n).toLocaleString("en-IN")}`;
}

export function generateQuotationPdf(data: QuotationPdfPayload) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const brandRgb = hexToRgb(data.bgColor, [28, 28, 28]);
  const brandFg = hexToRgb(data.textColor, [255, 255, 255]);

  // Top Header Band
  doc.setFillColor(...brandRgb);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(...brandFg);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(data.companyName.toUpperCase(), margin, 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("SecureDrive Insurance Advisory · Preferred Channel Partner", margin, 18.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`${data.quoteNumber} (v${data.version})`, pageWidth - margin, 12, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Date: ${data.dateLabel}`, pageWidth - margin, 18.5, { align: "right" });

  // Title Bar
  let y = 35;
  doc.setFillColor(246, 246, 245);
  doc.setDrawColor(220, 220, 218);
  doc.roundedRect(margin, y, contentWidth, 9, 1.5, 1.5, "FD");
  doc.setTextColor(28, 28, 28);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(
    `${data.policyType.toUpperCase()} MOTOR INSURANCE RENEWAL QUOTATION`,
    pageWidth / 2,
    y + 6,
    { align: "center" },
  );

  // KPI Strip (4 boxes)
  y += 13;
  const boxW = (contentWidth - 9) / 4;
  const kpis = [
    { label: "IDV", val: inr(data.breakdown.idv) },
    { label: "OFFERED DISCOUNT", val: `${data.breakdown.discountPercent}%` },
    { label: "NCB", val: `${data.breakdown.ncbPercent}%` },
    { label: "FINAL PAYABLE", val: inr(data.breakdown.finalPayablePremium) },
  ];
  kpis.forEach((k, i) => {
    const x = margin + i * (boxW + 3);
    const isLast = i === 3;
    doc.setFillColor(isLast ? 237 : 250, isLast ? 224 : 250, isLast ? 99 : 249);
    doc.setDrawColor(210, 210, 208);
    doc.roundedRect(x, y, boxW, 14, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(95, 95, 95);
    doc.text(k.label, x + 3, y + 4.8);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(28, 28, 28);
    doc.text(k.val, x + 3, y + 11);
  });

  // Insured & Vehicle Details Table
  y += 18;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [28, 28, 28], lineColor: [220, 220, 218] },
    headStyles: { fillColor: brandRgb, textColor: brandFg, fontStyle: "bold" },
    head: [["Insured Details", "Vehicle Details"]],
    body: [
      [
        `Name: ${data.customerName || "Valued Customer"}\nContact: ${data.customerMobile || "—"}\nAddress: ${data.customerAddress || "On file"}`,
        `Reg. No: ${data.registrationNo || "—"}\nModel: ${data.vehicleLabel || "—"}\nFuel: ${data.fuelType || "—"}   |   Due: ${data.dueDateLabel || "—"}`,
      ],
    ],
  });

  const afterDetailsY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Schedule of Premium Table
  const scheduleBody: [string, string][] = [
    ["Insured Declared Value (IDV)", inr(data.breakdown.idv)],
    [`Basic OD Premium (${data.breakdown.tariffRate}%)`, inr(data.breakdown.basicOdPremium)],
  ];
  if (data.breakdown.cngKitOd > 0) {
    scheduleBody.push([`CNG Kit OD (CNG IDV ${inr(data.breakdown.cngIdv)})`, inr(data.breakdown.cngKitOd)]);
  }
  scheduleBody.push(
    [`Less: Offered Discount (${data.breakdown.discountPercent}%)`, `- ${inr(data.breakdown.discountAmount)}`],
    [`Less: No Claim Bonus (${data.breakdown.ncbPercent}%)`, `- ${inr(data.breakdown.ncbAmount)}`],
    ["Net Own Damage (OD) Premium", inr(data.breakdown.finalOdPremium)],
    [`AddOn Cover (${data.addonPlan || "Standard"} @ ${data.breakdown.addonRatePercent}%)`, inr(data.breakdown.addonPremium)],
  );
  if (data.breakdown.fixedBenefit > 0) {
    scheduleBody.push([`Plan Fixed Benefits (${data.policyType})`, inr(data.breakdown.fixedBenefit)]);
  }
  if (data.breakdown.tpAndAccessoriesTotal > 0) {
    scheduleBody.push(["Third Party, PA & Accessories", inr(data.breakdown.tpAndAccessoriesTotal)]);
  }
  scheduleBody.push(
    ["Taxable Subtotal", inr(data.breakdown.subtotalBeforeGst)],
    [`GST (${data.breakdown.gstPercent}%)`, inr(data.breakdown.gstAmount)],
    ["FINAL PAYABLE PREMIUM", inr(data.breakdown.finalPayablePremium)],
  );

  autoTable(doc, {
    startY: afterDetailsY,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2.3, textColor: [28, 28, 28], lineColor: [220, 220, 218] },
    headStyles: { fillColor: brandRgb, textColor: brandFg, fontStyle: "bold" },
    columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
    head: [["Schedule of Premium", "Amount"]],
    body: scheduleBody,
    didParseCell: (hookData) => {
      if (hookData.section === "body" && hookData.row.index === scheduleBody.length - 1) {
        hookData.cell.styles.fillColor = [237, 224, 99];
        hookData.cell.styles.fontStyle = "bold";
        hookData.cell.styles.fontSize = 9.5;
      }
    },
  });

  let nextY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Cheque / Payment Instruction
  doc.setFillColor(246, 246, 245);
  doc.setDrawColor(210, 210, 208);
  doc.roundedRect(margin, nextY, contentWidth, 10, 1.5, 1.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(28, 28, 28);
  doc.text(
    `Kindly draw the cheque / payment in favour of ${data.companyName} for ${inr(data.breakdown.finalPayablePremium)}`,
    pageWidth / 2,
    nextY + 6.3,
    { align: "center" },
  );
  nextY += 14;

  // Policy Coverages (2-column)
  if (data.coverages.length > 0 && nextY < 265) {
    const half = Math.ceil(data.coverages.length / 2);
    const left = data.coverages.slice(0, half);
    const right = data.coverages.slice(half);
    const covRows = left.map((item, idx) => [`• ${item}`, right[idx] ? `• ${right[idx]}` : ""]);

    autoTable(doc, {
      startY: nextY,
      margin: { left: margin, right: margin },
      theme: "plain",
      styles: { fontSize: 7.5, cellPadding: 1.2, textColor: [75, 75, 75] },
      headStyles: { fontSize: 8.5, textColor: [28, 28, 28], fontStyle: "bold" },
      head: [["Included Policy Coverages", ""]],
      body: covRows,
    });
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(130, 130, 130);
  doc.text(
    "Generated by SecureDrive Insurance CRM · Subject to insurer underwriting & NCB verification.",
    pageWidth / 2,
    pageHeight - 8,
    { align: "center" },
  );

  const fileSlug = (data.registrationNo || data.quoteNumber || "quotation").replace(/[^A-Za-z0-9_-]+/g, "_");
  doc.save(`${fileSlug}-${data.quoteNumber}.pdf`);
}
