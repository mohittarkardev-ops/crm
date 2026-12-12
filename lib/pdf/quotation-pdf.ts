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
  insuranceType?: string | null;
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

function hexToRgb(hex?: string | null, fallback: [number, number, number] = [31, 73, 125]): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return fallback;
  return [r, g, b];
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-IN");
}

function pairCoverages(rawList: string[]): [string, string][] {
  const pairs: [string, string][] = [];
  let i = 0;
  while (i < rawList.length) {
    const cur = rawList[i]?.trim() ?? "";
    const colonIdx = cur.indexOf(":");
    if (colonIdx > 0 && colonIdx < cur.length - 1) {
      pairs.push([cur.slice(0, colonIdx).trim().toUpperCase(), cur.slice(colonIdx + 1).trim().toUpperCase()]);
      i += 1;
    } else {
      const next = rawList[i + 1]?.trim() ?? "";
      pairs.push([cur.toUpperCase(), next.toUpperCase()]);
      i += 2;
    }
  }
  return pairs;
}

const DEFAULT_COVERAGES: string[] = [
  "CASHLESS CLAIM SETTLEMENT: AUTHORISED WORKSHOP",
  "ZERO DEPRECIATION (BUMPER TO BUMPER): FIBER, RUBBER, GLASS, PLASTIC, METAL, DENT & PAINT",
  "ENGINE COVER ACCIDENTAL: COVER IN CASE OF ACCIDENT ONLY",
  "CONSUMABLES COVER: (NUT BOLT, RIVETS, COOLANT, OIL, BEARINGS, AIR BAG)",
  "ENGINE PROTECTION COVER (100% COVER): DUE TO WATER AND OIL DAMAGE",
  "GEARBOX PROTECTION COVER: DUE TO WATER AND OIL DAMAGE",
  "TYRE COVER ACCIDENTAL: TYRE REPLACEMENT IN CASE OF ACCIDENTAL DAMAGE",
  "NATURAL DISASTERS COVER: FLOODS, EARTHQUAKES, FIRE, STORMS, CYCLONE",
  "KEY REPLACEMENT COVER: REIMBURSEMENT OF CAR KEY & LOCK DAMAGES",
  "24X7 ROAD SIDE ASSISTANCE COVER: (RSA TOLL FREE NUMBER - 1800-267-9000)",
];

export function generateQuotationPdf(data: QuotationPdfPayload) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;

  const brandRgb = hexToRgb(data.bgColor, [31, 73, 125]);
  const brandFg = hexToRgb(data.textColor, [255, 255, 255]);
  const black: [number, number, number] = [0, 0, 0];

  const policyUpper = data.policyType.toUpperCase();
  const isSaod = policyUpper === "SAOD";
  const policyBannerTitle = isSaod
    ? "STAND ALONE OWN DAMAGE"
    : policyUpper.includes("TP")
      ? "THIRD PARTY LIABILITY"
      : "PACKAGE";
  const insTypeLabel = (data.insuranceType || "RENEWAL").toUpperCase();
  const b = data.breakdown;

  // 1. Header Box
  let y = 10;
  doc.setDrawColor(...black);
  doc.setLineWidth(0.4);
  doc.rect(margin, y, contentWidth, 18);

  doc.setTextColor(...black);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(data.companyName.toUpperCase(), margin + 4, y + 7.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(`${data.quoteNumber} · v${data.version} · ${data.dateLabel}`, margin + 4, y + 13);

  doc.setTextColor(...brandRgb);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("SecureDrive", pageWidth - margin - 4, y + 7.5, { align: "right" });
  doc.setFontSize(7.5);
  doc.text(`${data.companyName.toUpperCase()} PREFERRED CHANNEL PARTNER`, pageWidth - margin - 4, y + 13, {
    align: "right",
  });

  // 2. Main Title Banner
  y += 18;
  doc.setFillColor(...brandRgb);
  doc.rect(margin, y, contentWidth, 7, "FD");
  doc.setTextColor(...brandFg);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(`${policyBannerTitle} MOTOR INSURANCE ${insTypeLabel} QUOTATION`, pageWidth / 2, y + 4.8, {
    align: "center",
  });

  // 3. Insured Details Table
  y += 7;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: black,
      lineColor: black,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.28, fontStyle: "bold" },
      1: { cellWidth: contentWidth * 0.72, halign: "center" },
    },
    body: [
      ["INSURED PERSON NAME", (data.customerName || "VALUED CUSTOMER").toUpperCase()],
      ["INSURED ADDRESS", (data.customerAddress || "ON FILE").toUpperCase()],
      ["INSURED CONTACT NUMBER", data.customerMobile || "—"],
    ],
  });

  // 4. Vehicle Basic Details
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  doc.setFillColor(...brandRgb);
  doc.rect(margin, y, contentWidth, 6.5, "FD");
  doc.setTextColor(...brandFg);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("VEHICLE BASIC DETAILS", pageWidth / 2, y + 4.5, { align: "center" });

  y += 6.5;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: black,
      lineColor: black,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.22, fontStyle: "bold" },
      1: { cellWidth: contentWidth * 0.42, halign: "center", fontStyle: "bold" },
      2: { cellWidth: contentWidth * 0.14, fontStyle: "bold" },
      3: { cellWidth: contentWidth * 0.22, halign: "center" },
    },
    body: [
      ["MODEL", (data.vehicleLabel || "—").toUpperCase(), "FUEL", (data.fuelType || "—").toUpperCase()],
      ["VEHICLE NO", (data.registrationNo || "—").toUpperCase(), "DUE DATE", data.dueDateLabel || "—"],
    ],
  });

  // 5. Schedule of Premium
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  doc.setFillColor(...brandRgb);
  doc.rect(margin, y, contentWidth, 6.5, "FD");
  doc.setTextColor(...brandFg);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("SCHEDULE OF PREMIUM", pageWidth / 2, y + 4.5, { align: "center" });

  y += 6.5;
  const scheduleBody = isSaod
    ? [
        [
          { content: "INSURED DECLARE VALUE", styles: { fontStyle: "bold" as const } },
          "",
          { content: fmt(b.idv), styles: { halign: "center" as const, fontStyle: "bold" as const } },
          { content: "ADD ON RATE", styles: { fontStyle: "bold" as const } },
          { content: `${b.addonRatePercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.addonPremium), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ],
        [
          "BASIC OD PREMIUM",
          { content: String(b.tariffRate), styles: { halign: "center" as const } },
          { content: fmt(b.basicOdPremium), styles: { halign: "center" as const } },
          {
            content: "FIX PREMIUM ON ADDON",
            colSpan: 2,
            rowSpan: 4,
            styles: {
              fillColor: brandRgb,
              textColor: brandFg,
              fontStyle: "bold" as const,
              halign: "center" as const,
              valign: "middle" as const,
            },
          },
          {
            content: fmt(b.fixedBenefit),
            rowSpan: 4,
            styles: { halign: "center" as const, valign: "middle" as const, fontStyle: "bold" as const },
          },
        ],
        [
          "CNG KIT",
          { content: String(b.cngIdv), styles: { halign: "center" as const, fillColor: [241, 241, 241] as [number, number, number] } },
          { content: fmt(b.cngKitOd), styles: { halign: "center" as const } },
        ],
        [
          "OFFERED DISCOUNT",
          { content: `${b.discountPercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.discountAmount), styles: { halign: "center" as const } },
        ],
        [
          "GROSS OD PREMIUM",
          "",
          { content: fmt(b.grossOdPremium), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ],
        [
          "NO CLAIM BONUS",
          { content: `${b.ncbPercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.ncbAmount), styles: { halign: "center" as const } },
          { content: "ADD ON PREMIUM (BEFORE TAX)", colSpan: 2, styles: { fontStyle: "bold" as const } },
          { content: fmt(b.subtotalBeforeGst), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ],
        [
          { content: "FINAL OD PREMIUM", styles: { fontStyle: "bold" as const } },
          "",
          { content: fmt(b.finalOdPremium), styles: { halign: "center" as const, fontStyle: "bold" as const } },
          { content: "GST", styles: { fontStyle: "bold" as const } },
          { content: `${b.gstPercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.gstAmount), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ],
      ]
    : [
        [
          { content: "INSURED DECLARE VALUE", styles: { fontStyle: "bold" as const } },
          "",
          { content: fmt(b.idv), styles: { halign: "center" as const, fontStyle: "bold" as const } },
          { content: "ADD ON RATE", styles: { fontStyle: "bold" as const } },
          { content: `${b.addonRatePercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.addonPremium), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ],
        [
          "BASIC OD PREMIUM",
          { content: String(b.tariffRate), styles: { halign: "center" as const } },
          { content: fmt(b.basicOdPremium), styles: { halign: "center" as const } },
          "KEY REPLACEMENT, RSA, HT & ET",
          "",
          { content: fmt(b.fixedBenefit), styles: { halign: "center" as const } },
        ],
        [
          "CNG KIT",
          { content: String(b.cngIdv), styles: { halign: "center" as const } },
          { content: fmt(b.cngKitOd), styles: { halign: "center" as const } },
          "THIRD PARTY PREMIUM",
          "",
          { content: fmt(b.thirdPartyPremium), styles: { halign: "center" as const } },
        ],
        [
          "ELECTRICAL ACC",
          "",
          { content: fmt(b.electricalAcc), styles: { halign: "center" as const } },
          "CNG KIT TP",
          "",
          { content: fmt(b.cngKitTp), styles: { halign: "center" as const } },
        ],
        [
          "NON ELECTRICAL ACC",
          "",
          { content: fmt(b.nonElectricalAcc), styles: { halign: "center" as const } },
          "PA TO DRIVER",
          "",
          { content: fmt(b.paToDriver), styles: { halign: "center" as const } },
        ],
        [
          "OFFERED DISCOUNT",
          { content: `${b.discountPercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.discountAmount), styles: { halign: "center" as const } },
          "PA TO UNNAMED PASSENGER & DRIVER",
          "",
          { content: fmt(b.paToUnnamedPassenger), styles: { halign: "center" as const } },
        ],
        [
          "GROSS OD PREMIUM",
          "",
          { content: fmt(b.grossOdPremium), styles: { halign: "center" as const, fontStyle: "bold" as const } },
          "PA TO OWNER",
          "",
          { content: fmt(b.paToOwner), styles: { halign: "center" as const } },
        ],
        [
          "NO CLAIM BONUS",
          { content: `${b.ncbPercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.ncbAmount), styles: { halign: "center" as const } },
          { content: "TOTAL PREMIUM (BEFORE TAX)", styles: { fontStyle: "bold" as const } },
          "",
          { content: fmt(b.subtotalBeforeGst), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ],
        [
          { content: "FINAL OD PREMIUM", styles: { fontStyle: "bold" as const } },
          "",
          { content: fmt(b.finalOdPremium), styles: { halign: "center" as const, fontStyle: "bold" as const } },
          { content: "GST", styles: { fontStyle: "bold" as const } },
          { content: `${b.gstPercent}%`, styles: { halign: "center" as const } },
          { content: fmt(b.gstAmount), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ],
      ];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: {
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: black,
      lineColor: black,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.24 },
      1: { cellWidth: contentWidth * 0.1 },
      2: { cellWidth: contentWidth * 0.14 },
      3: { cellWidth: contentWidth * 0.26 },
      4: { cellWidth: contentWidth * 0.1 },
      5: { cellWidth: contentWidth * 0.16 },
    },
    body: scheduleBody,
  });

  // 6. Final Payable Premium Banner
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  doc.setFillColor(...brandRgb);
  doc.rect(margin, y, contentWidth / 2, 8, "FD");
  doc.rect(margin + contentWidth / 2, y, contentWidth / 2, 8, "FD");
  doc.setTextColor(...brandFg);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("FINAL PAYABLE PREMIUM RS.", margin + contentWidth * 0.25, y + 5.5, { align: "center" });
  doc.text(fmt(b.finalPayablePremium), margin + contentWidth * 0.75, y + 5.5, { align: "center" });

  // 7. Policy Coverages
  y += 8;
  doc.setFillColor(...brandRgb);
  doc.rect(margin, y, contentWidth, 6.5, "FD");
  doc.setTextColor(...brandFg);
  doc.setFontSize(8.5);
  doc.text("POLICY COVERAGES", pageWidth / 2, y + 4.5, { align: "center" });

  y += 6.5;
  const covList = pairCoverages(data.coverages.length > 0 ? data.coverages : DEFAULT_COVERAGES);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: {
      fontSize: 7,
      cellPadding: 1.7,
      textColor: black,
      lineColor: black,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.5, fontStyle: "bold" },
      1: { cellWidth: contentWidth * 0.5, fontStyle: "bold" },
    },
    body: covList.map(([l, r]) => [l ? `- ${l}` : "", r ? `- ${r}` : ""]),
  });

  // 8. Cheque Footer
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  doc.setDrawColor(...black);
  doc.rect(margin, y, contentWidth, 6);
  doc.setTextColor(...black);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("KINDLY WRITE THE CHEQUE IN FAVOUR OF:-", margin + 3, y + 4.2);

  y += 6;
  doc.setFillColor(...brandRgb);
  doc.rect(margin, y, contentWidth, 8, "FD");
  doc.setTextColor(...brandFg);
  doc.setFontSize(10);
  doc.text(data.companyName.toUpperCase(), margin + 4, y + 5.5);
  doc.text(`Rs. ${fmt(b.finalPayablePremium)}`, pageWidth - margin - 4, y + 5.5, { align: "right" });

  doc.save(`${data.quoteNumber}-${data.registrationNo || "Quote"}.pdf`);
}
