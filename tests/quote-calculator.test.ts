import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateIrdaTariffRate,
  calculateMotorQuote,
  inferCityZone,
  matchAddonRate,
  matchDiscountRange,
  matchMasterIdv,
  type AddonRateRule,
  type DiscountRule,
  type MasterIdvEntry,
} from "@/lib/quote-calculator";

test("1. SAOD quote calculation matches Indian motor insurance math", () => {
  // Reference example: IDV 479400, Tariff 3.191%, Discount 75%, NCB 20%, AddOn 0.52%, Fix 986, GST 18%
  const q = calculateMotorQuote({
    idv: 479400,
    tariffRate: 3.191,
    discountPercent: 75,
    ncbPercent: 20,
    addonRatePercent: 0.52,
    fixedBenefit: 986,
    policyType: "SAOD",
    gstPercent: 18,
  });

  assert.equal(q.basicOdPremium, 15298);
  assert.equal(q.discountAmount, 11474);
  assert.equal(q.grossOdPremium, 3824);
  assert.equal(q.ncbAmount, 765);
  assert.equal(q.finalOdPremium, 3059);
  assert.equal(q.addonPremium, 2493);
  assert.equal(q.subtotalBeforeGst, 3059 + 2493 + 986);
  assert.equal(q.gstAmount, 1177);
  assert.equal(q.finalPayablePremium, 7715);
});

test("2. Package policy includes TP, PA to Owner, and Accessories", () => {
  const q = calculateMotorQuote({
    idv: 500000,
    tariffRate: 3.191,
    discountPercent: 50,
    ncbPercent: 20,
    addonRatePercent: 0.5,
    fixedBenefit: 499,
    policyType: "Package",
    gstPercent: 18,
    thirdPartyPremium: 3416,
    paToOwner: 320,
    addPaToOwner: true,
  });

  assert.equal(q.tpAndAccessoriesTotal, 3736);
  assert.ok(q.finalPayablePremium > 10000);
});

test("2b. Reference portal CNG & Math.ceil logic matches exact portal figures", () => {
  // Reference lead 73574 (PETROL, IDV 479400, Disc 85%, NCB 0, AddOn 0.52%, Fix 986, GST 18%) -> 6813
  const petrol = calculateMotorQuote({
    idv: 479400,
    fuelType: "PETROL",
    tariffRate: 3.191,
    discountPercent: 85,
    ncbPercent: 0,
    addonRatePercent: 0.52,
    fixedBenefit: 986,
    policyType: "SAOD",
    gstPercent: 18,
  });
  assert.equal(petrol.basicOdPremium, 15298);
  assert.equal(petrol.discountAmount, 13004);
  assert.equal(petrol.grossOdPremium, 2294);
  assert.equal(petrol.addonPremium, 2493);
  assert.equal(petrol.subtotalBeforeGst, 5773);
  assert.equal(petrol.gstAmount, 1040);
  assert.equal(petrol.finalPayablePremium, 6813);

  // Reference lead 73252 (PETROL/CNG, IDV 968150, Disc 87%, NCB 20%, AddOn 0.37%, Fix 986, GST 18%) -> 9372
  const cng = calculateMotorQuote({
    idv: 968150,
    fuelType: "PETROL/CNG",
    tariffRate: 3.191,
    discountPercent: 87,
    ncbPercent: 20,
    addonRatePercent: 0.37,
    fixedBenefit: 986,
    policyType: "SAOD",
    gstPercent: 18,
  });
  assert.equal(cng.basicOdPremium, 30894);
  assert.equal(cng.discountAmount, 26878);
  assert.equal(cng.grossOdPremium, 4016);
  assert.equal(cng.cngKitOd, 201);
  assert.equal(cng.ncbAmount, 844);
  assert.equal(cng.finalOdPremium, 3373);
  assert.equal(cng.addonPremium, 3583);
  assert.equal(cng.subtotalBeforeGst, 7942);
  assert.equal(cng.gstAmount, 1430);
  assert.equal(cng.finalPayablePremium, 9372);
});

test("3. matchAddonRate picks most specific matching rule", () => {
  const rules: AddonRateRule[] = [
    {
      id: "1",
      company_name: "TATA AIG GIC LTD",
      manufacturer_name: null,
      model: null,
      segment: null,
      fuel_type: null,
      vehicle_age: 1,
      addon_plan: "ZCE",
      rate: 0.45,
      ncb: null,
      city: null,
      is_active: true,
    },
    {
      id: "2",
      company_name: "TATA AIG GIC LTD",
      manufacturer_name: "MARUTI MOTOR LTD",
      model: "SWIFT",
      segment: null,
      fuel_type: "PETROL",
      vehicle_age: 1,
      addon_plan: "ZCE",
      rate: 0.52,
      ncb: 20,
      city: "RAJKOT",
      is_active: true,
    },
  ];

  const rate = matchAddonRate(rules, {
    companyName: "TATA AIG GIC LTD",
    addonPlan: "ZCE",
    manufacturer: "MARUTI MOTOR LTD",
    model: "SWIFT",
    fuelType: "PETROL",
    city: "RAJKOT",
    ncb: 20,
    vehicleAge: 1,
  });
  assert.equal(rate, 0.52);
});

test("4. matchDiscountRange returns min and max discount bounds", () => {
  const rules: DiscountRule[] = [
    {
      id: "d1",
      company_name: "GO DIGIT GENERAL INSURANCE LTD",
      manufacturer_name: "MARUTI MOTOR LTD",
      model: null,
      segment: null,
      fuel_type: null,
      vehicle_age: 1,
      min_discount: 75,
      max_discount: 85,
      ncb: null,
      city: null,
      is_active: true,
    },
  ];

  const range = matchDiscountRange(rules, {
    companyName: "GO DIGIT GENERAL INSURANCE LTD",
    manufacturer: "MARUTI MOTOR LTD",
    vehicleAge: 1,
  });
  assert.deepEqual(range, { minDiscount: 75, maxDiscount: 85 });
});

test("5. calculateIrdaTariffRate matches all 9 IRDA matrix slabs for Zone A & Zone B", () => {
  assert.equal(inferCityZone("AHMEDABAD"), "A");
  assert.equal(inferCityZone("RAJKOT"), "B");

  // <= 1000 cc
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 998, vehicleAge: 3 }), 3.127);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 998, vehicleAge: 3 }), 3.039);
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 998, vehicleAge: 7 }), 3.283);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 998, vehicleAge: 7 }), 3.191);
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 998, vehicleAge: 12 }), 3.361);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 998, vehicleAge: 12 }), 3.267);

  // 1000 - 1500 cc
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 1197, vehicleAge: 4 }), 3.283);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 1197, vehicleAge: 4 }), 3.191);
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 1497, vehicleAge: 8 }), 3.447);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 1497, vehicleAge: 8 }), 3.351);
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 1500, vehicleAge: 11 }), 3.529);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 1500, vehicleAge: 11 }), 3.43);

  // > 1500 cc
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 1998, vehicleAge: 2 }), 3.44);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 1998, vehicleAge: 2 }), 3.343);
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 2179, vehicleAge: 6 }), 3.612);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 2179, vehicleAge: 6 }), 3.51);
  assert.equal(calculateIrdaTariffRate({ zone: "A", cubicCapacity: 2179, vehicleAge: 14 }), 3.698);
  assert.equal(calculateIrdaTariffRate({ zone: "B", cubicCapacity: 2179, vehicleAge: 14 }), 3.594);
});

test("6. matchMasterIdv finds 1st year IDV by Make and Model & Variant", () => {
  const entries: MasterIdvEntry[] = [
    { id: "i1", make: "MARUTI", model_variant: "SWIFT VXI", first_year_idv: 650000, cubic_capacity: 1197, is_active: true },
    { id: "i2", make: "MARUTI", model_variant: "SWIFT", first_year_idv: 590000, cubic_capacity: 1197, is_active: true },
  ];
  assert.equal(matchMasterIdv(entries, { make: "MARUTI", model: "SWIFT", variant: "VXI" })?.first_year_idv, 650000);
  assert.equal(matchMasterIdv(entries, { make: "MARUTI", model: "SWIFT" })?.first_year_idv, 590000);
});
