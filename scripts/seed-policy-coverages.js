const fs = require("fs");
const path = require("path");

const env = Object.fromEntries(
  fs
    .readFileSync(path.join(__dirname, "..", ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const { createClient } = require("@supabase/supabase-js");
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

const COVERAGES_PAIRED = [
  "CASHLESS CLAIM SETTLEMENT: AUTHORISED WORKSHOP",
  "ZERO DEPRECIATION (BUMPER TO BUMPER): FIBER, RUBBER, GLASS, PLASTIC, METAL, DENT & PAINT",
  "ENGINE COVER ACCIDENTAL: COVER IN CASE OF ACCIDENT ONLY",
  "CONSUMABLES COVER: (NUT BOLT, RIVETS, COOLANT, OIL, BEARINGS, AIR BAG)",
  "ENGINE PROTECTION COVER (100% COVER): DUE TO WATER AND OIL DAMAGE",
  "GEARBOX PROTECTION COVER: DUE TO WATER AND OIL DAMAGE",
  "TYRE COVER ACCIDENTAL: TYRE REPLACEMENT IN CASE OF ACCIDENTAL DAMAGE",
  "TYRE SECURE COVER: TYRE COVER IN CASE OF NON-ACCIDENTAL CASE",
  "RETURN TO INVOICE COVER: FULL INVOICE VALUE COVER IN CASE OF TOTAL LOSS OR THEFT",
  "NATURAL DISASTERS COVER: FLOODS, EARTHQUAKES, FIRE, STORMS, CYCLONE",
  "RAT BITING COVER: RODENTS CHEWING ON WIRES ARE COVERED",
  "KEY REPLACEMENT COVER: REIMBURSEMENT OF CAR KEY & LOCK DAMAGES",
  "PERSONAL BELONGINGS COVER: ELECTRONICS ITEMS (MOBILE, LAPTOP, ETC.)",
  "EMERGENCY MEDICAL ASSISTANCE COVER: COVER IN CASE OF ACCIDENTAL INJURY",
  "NO HIDDEN CHARGES DEDUCTION: NO SALVAGE & LABOUR COST DEDUCTED IN CLAIM",
  "3 MONTHS WARRANTY ON PAINTS: SIX MONTH WARRANTY ON REPLACED PARTS",
  "24X7 ROAD SIDE ASSISTANCE COVER: (RSA TOLL FREE NUMBER - 1800-267-9000)",
  "ELECTRIC SURGE SECURE COVER: CHARGING EQUIPMENT, BATTERY & SHORT CIRCUIT COVER",
  "EMERGENCY TRAVEL & HOTEL EXPENSE COVER: IN CASE OF ACCIDENT TRAVEL & HOTEL STAY COVER",
];

(async () => {
  const del = await sb.from("master_lookups").delete().eq("master_type", "policy_coverage");
  if (del.error) {
    console.error("Delete error:", del.error.message);
    process.exit(1);
  }
  const rows = COVERAGES_PAIRED.map((name, idx) => ({
    master_type: "policy_coverage",
    name,
    sort_order: idx + 1,
    is_active: true,
  }));
  const ins = await sb.from("master_lookups").insert(rows);
  if (ins.error) {
    console.error("Insert error:", ins.error.message);
    process.exit(1);
  }
  console.log("Seeded", rows.length, "paired policy_coverage rows.");
})();
