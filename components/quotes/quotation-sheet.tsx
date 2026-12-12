"use client";

import { ShieldCheck } from "lucide-react";
import { InsurerLogo } from "@/components/ui/insurer-logo";
import type { QuoteBreakdown } from "@/lib/quote-calculator";

export type QuotationSheetProps = {
  quoteNumber: string;
  version: number;
  dateLabel: string;
  companyName: string;
  logoUrl?: string | null;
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

function fmtNum(n: number): string {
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
  "CASHLESS CLAIM SETTLEMENT",
  "AUTHORISED WORKSHOP",
  "ZERO DEPRECIATION (BUMPER TO BUMPER)",
  "FIBER, RUBBER, GLASS, PLASTIC, METAL, DENT & PAINT",
  "ENGINE COVER ACCIDENTAL",
  "COVER IN CASE OF ACCIDENT ONLY",
  "CONSUMABLES COVER",
  "(NUT BOLT, RIVETS, COOLANT, OIL, BEARINGS, AIR BAG)",
  "ENGINE PROTECTION COVER (100% COVER)",
  "DUE TO WATER AND OIL DAMAGE",
  "GEARBOX PROTECTION COVER",
  "DUE TO WATER AND OIL DAMAGE",
  "TYRE COVER ACCIDENTAL",
  "TYRE REPLACEMENT IN CASE OF ACCIDENTAL DAMAGE",
  "NATURAL DISASTERS COVER",
  "FLOODS, EARTHQUAKES, FIRE, STORMS, CYCLONE",
  "KEY REPLACEMENT COVER",
  "REIMBURSEMENT OF CAR KEY & LOCK DAMAGES",
  "24X7 ROAD SIDE ASSISTANCE COVER",
  "(RSA TOLL FREE NUMBER - 1800-267-9000)",
];

export function QuotationSheet(props: QuotationSheetProps) {
  const brandBg = props.bgColor || "#1f497d";
  const brandFg = props.textColor || "#ffffff";
  const policyUpper = props.policyType.toUpperCase();
  const isSaod = policyUpper === "SAOD";
  const policyBannerTitle = isSaod
    ? "STAND ALONE OWN DAMAGE"
    : policyUpper.includes("TP")
      ? "THIRD PARTY LIABILITY"
      : "PACKAGE";
  const insTypeLabel = (props.insuranceType || "RENEWAL").toUpperCase();

  const b = props.breakdown;
  const coverageRows = pairCoverages(props.coverages.length > 0 ? props.coverages : DEFAULT_COVERAGES);

  return (
    <div className="overflow-hidden rounded-card border-2 border-black bg-white text-[11px] leading-tight text-black shadow-card">
      {/* Top Header: Insurer Branding (Left) + SecureDrive Channel Partner Branding (Right) */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-black bg-white px-5 py-3.5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-tile border border-neutral-200 bg-white p-1.5 shadow-xs">
            <InsurerLogo name={props.companyName} logoUrl={props.logoUrl} size="md" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-wide text-black">{props.companyName.toUpperCase()}</p>
            <p className="mt-0.5 font-mono text-[10px] font-semibold tracking-wider text-neutral-600">
              {props.quoteNumber} · v{props.version} · {props.dateLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-right">
          <div>
            <div className="flex items-center justify-end gap-1.5">
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-control"
                style={{ backgroundColor: brandBg, color: brandFg }}
              >
                <ShieldCheck size={12} />
              </span>
              <span className="text-base font-extrabold tracking-tight text-black">SecureDrive</span>
            </div>
            <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-wider" style={{ color: brandBg }}>
              {props.companyName.toUpperCase()} PREFERRED CHANNEL PARTNER
            </p>
          </div>
        </div>
      </div>

      {/* Main Quotation Title Banner */}
      <div
        className="border-b-2 border-black px-4 py-1.5 text-center text-xs font-extrabold uppercase tracking-wide underline"
        style={{ backgroundColor: brandBg, color: brandFg }}
      >
        {policyBannerTitle} MOTOR INSURANCE {insTypeLabel} QUOTATION
      </div>

      {/* Insured Details */}
      <table className="w-full border-collapse text-[11px]">
        <tbody>
          <tr className="border-b border-black">
            <td className="w-[28%] border-r border-black px-3 py-1.5 font-semibold uppercase">
              INSURED PERSON NAME
            </td>
            <td className="px-3 py-1.5 text-center font-bold uppercase">
              {props.customerName || "VALUED CUSTOMER"}
            </td>
          </tr>
          <tr className="border-b border-black">
            <td className="border-r border-black px-3 py-1.5 font-semibold uppercase">
              INSURED ADDRESS
            </td>
            <td className="px-3 py-1.5 text-center uppercase">
              {props.customerAddress || "ON FILE"}
            </td>
          </tr>
          <tr className="border-b-2 border-black">
            <td className="border-r border-black px-3 py-1.5 font-semibold uppercase">
              INSURED CONTACT NUMBER
            </td>
            <td className="px-3 py-1.5 text-center font-semibold tabular-nums">
              {props.customerMobile || "—"}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Vehicle Basic Details Banner */}
      <div
        className="border-b-2 border-black px-4 py-1 text-center text-xs font-extrabold uppercase tracking-wide underline"
        style={{ backgroundColor: brandBg, color: brandFg }}
      >
        VEHICLE BASIC DETAILS
      </div>

      <table className="w-full border-collapse text-[11px]">
        <tbody>
          <tr className="border-b border-black">
            <td className="w-[22%] border-r border-black px-3 py-1.5 font-semibold uppercase">MODEL</td>
            <td className="w-[42%] border-r border-black px-3 py-1.5 text-center font-semibold uppercase">
              {props.vehicleLabel || "—"}
            </td>
            <td className="w-[14%] border-r border-black px-3 py-1.5 font-semibold uppercase">FUEL</td>
            <td className="w-[22%] px-3 py-1.5 text-center font-semibold uppercase">
              {props.fuelType || "—"}
            </td>
          </tr>
          <tr className="border-b-2 border-black">
            <td className="border-r border-black px-3 py-1.5 font-semibold uppercase">VEHICLE NO</td>
            <td className="border-r border-black px-3 py-1.5 text-center font-mono font-bold uppercase">
              {props.registrationNo || "—"}
            </td>
            <td className="border-r border-black px-3 py-1.5 font-semibold uppercase">DUE DATE</td>
            <td className="px-3 py-1.5 text-center font-semibold tabular-nums">
              {props.dueDateLabel || "—"}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Schedule of Premium Banner */}
      <div
        className="border-b-2 border-black px-4 py-1 text-center text-xs font-extrabold uppercase tracking-wide underline"
        style={{ backgroundColor: brandBg, color: brandFg }}
      >
        SCHEDULE OF PREMIUM
      </div>

      {/* 6-Column Split Premium Schedule */}
      {isSaod ? (
        <table className="w-full border-collapse text-[11px] tabular-nums">
          <tbody>
            <tr className="border-b border-black">
              <td className="w-[24%] border-r border-black px-2.5 py-1.5 font-bold uppercase">
                INSURED DECLARE VALUE
              </td>
              <td className="w-[10%] border-r border-black px-2 py-1.5 text-center"></td>
              <td className="w-[14%] border-r-2 border-black px-2.5 py-1.5 text-center font-bold">
                {fmtNum(b.idv)}
              </td>
              <td className="w-[26%] border-r border-black px-2.5 py-1.5 font-bold uppercase">
                ADD ON RATE
              </td>
              <td className="w-[10%] border-r border-black px-2 py-1.5 text-center font-semibold">
                {b.addonRatePercent}%
              </td>
              <td className="w-[16%] px-2.5 py-1.5 text-center font-bold">
                {fmtNum(b.addonPremium)}
              </td>
            </tr>

            <tr className="border-b border-black">
              <td className="border-r border-black px-2.5 py-1.5 font-semibold uppercase">BASIC OD PREMIUM</td>
              <td className="border-r border-black px-2 py-1.5 text-center">{b.tariffRate}</td>
              <td className="border-r-2 border-black px-2.5 py-1.5 text-center font-semibold">
                {fmtNum(b.basicOdPremium)}
              </td>
              <td
                colSpan={2}
                rowSpan={4}
                className="border-r border-black px-3 py-2 text-center align-middle text-xs font-extrabold uppercase"
                style={{ backgroundColor: brandBg, color: brandFg }}
              >
                FIX PREMIUM ON ADDON
              </td>
              <td rowSpan={4} className="px-2.5 py-2 text-center align-middle font-bold">
                {fmtNum(b.fixedBenefit)}
              </td>
            </tr>

            <tr className="border-b border-black">
              <td className="border-r border-black px-2.5 py-1.5 font-semibold uppercase">CNG KIT</td>
              <td className="border-r border-black bg-neutral-100 px-2 py-1.5 text-center text-neutral-500">
                {b.cngIdv}
              </td>
              <td className="border-r-2 border-black px-2.5 py-1.5 text-center font-semibold">
                {fmtNum(b.cngKitOd)}
              </td>
            </tr>

            <tr className="border-b border-black">
              <td className="border-r border-black px-2.5 py-1.5 font-semibold uppercase">OFFERED DISCOUNT</td>
              <td className="border-r border-black px-2 py-1.5 text-center">{b.discountPercent}%</td>
              <td className="border-r-2 border-black px-2.5 py-1.5 text-center font-semibold">
                {fmtNum(b.discountAmount)}
              </td>
            </tr>

            <tr className="border-b border-black">
              <td className="border-r border-black px-2.5 py-1.5 font-semibold uppercase">GROSS OD PREMIUM</td>
              <td className="border-r border-black px-2 py-1.5 text-center"></td>
              <td className="border-r-2 border-black px-2.5 py-1.5 text-center font-bold">
                {fmtNum(b.grossOdPremium)}
              </td>
            </tr>

            <tr className="border-b border-black">
              <td className="border-r border-black px-2.5 py-1.5 font-semibold uppercase">NO CLAIM BONUS</td>
              <td className="border-r border-black px-2 py-1.5 text-center">{b.ncbPercent}%</td>
              <td className="border-r-2 border-black px-2.5 py-1.5 text-center font-semibold">
                {fmtNum(b.ncbAmount)}
              </td>
              <td colSpan={2} className="border-r border-black px-2.5 py-1.5 font-bold uppercase">
                ADD ON PREMIUM (BEFORE TAX)
              </td>
              <td className="px-2.5 py-1.5 text-center font-bold">{fmtNum(b.subtotalBeforeGst)}</td>
            </tr>

            <tr className="border-b-2 border-black">
              <td className="border-r border-black px-2.5 py-1.5 font-bold uppercase">FINAL OD PREMIUM</td>
              <td className="border-r border-black px-2 py-1.5 text-center"></td>
              <td className="border-r-2 border-black px-2.5 py-1.5 text-center font-bold">
                {fmtNum(b.finalOdPremium)}
              </td>
              <td className="border-r border-black px-2.5 py-1.5 font-semibold uppercase">GST</td>
              <td className="border-r border-black px-2 py-1.5 text-center font-semibold">{b.gstPercent}%</td>
              <td className="px-2.5 py-1.5 text-center font-bold">{fmtNum(b.gstAmount)}</td>
            </tr>
          </tbody>
        </table>
      ) : (
        <table className="w-full border-collapse text-[11px] tabular-nums">
          <tbody>
            {[
              {
                l1: "INSURED DECLARE VALUE",
                l2: "",
                l3: fmtNum(b.idv),
                r1: "ADD ON RATE",
                r2: `${b.addonRatePercent}%`,
                r3: fmtNum(b.addonPremium),
              },
              {
                l1: "BASIC OD PREMIUM",
                l2: String(b.tariffRate),
                l3: fmtNum(b.basicOdPremium),
                r1: "KEY REPLACEMENT, RSA, HT & ET",
                r2: "",
                r3: fmtNum(b.fixedBenefit),
              },
              {
                l1: "CNG KIT",
                l2: String(b.cngIdv),
                l3: fmtNum(b.cngKitOd),
                r1: "THIRD PARTY PREMIUM",
                r2: "",
                r3: fmtNum(b.thirdPartyPremium),
              },
              {
                l1: "ELECTRICAL ACC",
                l2: "",
                l3: fmtNum(b.electricalAcc),
                r1: "CNG KIT TP",
                r2: "",
                r3: fmtNum(b.cngKitTp),
              },
              {
                l1: "NON ELECTRICAL ACC",
                l2: "",
                l3: fmtNum(b.nonElectricalAcc),
                r1: "PA TO DRIVER",
                r2: "",
                r3: fmtNum(b.paToDriver),
              },
              {
                l1: "OFFERED DISCOUNT",
                l2: `${b.discountPercent}%`,
                l3: fmtNum(b.discountAmount),
                r1: "PA TO UNNAMED PASSENGER & DRIVER",
                r2: "",
                r3: fmtNum(b.paToUnnamedPassenger),
              },
              {
                l1: "GROSS OD PREMIUM",
                l2: "",
                l3: fmtNum(b.grossOdPremium),
                r1: "PA TO OWNER",
                r2: "",
                r3: fmtNum(b.paToOwner),
              },
              {
                l1: "NO CLAIM BONUS",
                l2: `${b.ncbPercent}%`,
                l3: fmtNum(b.ncbAmount),
                r1: "TOTAL PREMIUM (BEFORE TAX)",
                r2: "",
                r3: fmtNum(b.subtotalBeforeGst),
              },
              {
                l1: "FINAL OD PREMIUM",
                l2: "",
                l3: fmtNum(b.finalOdPremium),
                r1: "GST",
                r2: `${b.gstPercent}%`,
                r3: fmtNum(b.gstAmount),
              },
            ].map((row, idx, arr) => (
              <tr key={row.l1} className={idx === arr.length - 1 ? "border-b-2 border-black" : "border-b border-black"}>
                <td className="w-[24%] border-r border-black px-2.5 py-1.5 font-semibold uppercase">{row.l1}</td>
                <td className="w-[10%] border-r border-black px-2 py-1.5 text-center">{row.l2}</td>
                <td className="w-[14%] border-r-2 border-black px-2.5 py-1.5 text-center font-semibold">{row.l3}</td>
                <td className="w-[26%] border-r border-black px-2.5 py-1.5 font-semibold uppercase">{row.r1}</td>
                <td className="w-[10%] border-r border-black px-2 py-1.5 text-center">{row.r2}</td>
                <td className="w-[16%] px-2.5 py-1.5 text-center font-semibold">{row.r3}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Final Payable Premium Banner */}
      <div
        className="grid grid-cols-2 border-b-2 border-black text-sm font-extrabold uppercase tracking-wide"
        style={{ backgroundColor: brandBg, color: brandFg }}
      >
        <div className="border-r-2 border-black px-4 py-2 text-center">FINAL PAYABLE PREMIUM RS.</div>
        <div className="px-4 py-2 text-center tabular-nums">{fmtNum(b.finalPayablePremium)}</div>
      </div>

      {/* Policy Coverages Banner */}
      <div
        className="border-b-2 border-black px-4 py-1.5 text-center text-xs font-extrabold uppercase tracking-wide underline"
        style={{ backgroundColor: brandBg, color: brandFg }}
      >
        POLICY COVERAGES
      </div>

      {/* 2-Column Coverages Table */}
      <table className="w-full border-collapse text-[10px]">
        <tbody>
          {coverageRows.map(([left, right], i) => (
            <tr key={i} className="border-b border-black">
              <td className="w-1/2 border-r border-black px-3 py-1.5 font-semibold uppercase">
                {left ? `- ${left}` : ""}
              </td>
              <td className="w-1/2 px-3 py-1.5 font-semibold uppercase">
                {right ? `- ${right}` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Cheque Footer */}
      <div className="border-t border-black bg-white px-3 py-1.5 text-[11px] font-bold uppercase">
        KINDLY WRITE THE CHEQUE IN FAVOUR OF:-
      </div>
      <div
        className="flex items-center justify-between border-t-2 border-black px-4 py-2 text-sm font-extrabold uppercase"
        style={{ backgroundColor: brandBg, color: brandFg }}
      >
        <span>{props.companyName.toUpperCase()}</span>
        <span className="tabular-nums">Rs. {fmtNum(b.finalPayablePremium)}</span>
      </div>
    </div>
  );
}
