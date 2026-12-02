/**
 * Seeds realistic dummy data for testing:
 * - Insurer brand colors, SAOD/Package benefits, PA to Owner, and branch addresses
 * - AddOn Rate Matrix rules (master_addon_rates)
 * - Discount Rule Matrix rules (master_discount_rules)
 * - 7 Master Data / Lead records across New, Hot, Positive, Quote Sent, and Converted stages
 * - 2 Clients + Policies + Mobile App Quote Requests (quote_requests)
 *
 * Run: node scripts/seed-leads-and-quotes-demo.js
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const envPath = path.resolve(__dirname, '..', '.env.local');
const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

async function run() {
  console.log('1. Updating 5 major insurers with brand colors, benefits & branch addresses...');
  const insurerUpdates = [
    {
      match: 'Tata AIG',
      bg_color: '#003A70',
      text_color: '#FFFFFF',
      saod_benefits: 986,
      package_benefits: 649,
      pa_to_owner: 320,
      addresses: [
        { city: 'AHMEDABAD', address: '3rd Floor, Zodiac Square, Sarkhej-Gandhinagar Hwy, Ahmedabad 380054' },
        { city: 'RAJKOT', address: '4th Floor, Imperial Heights, 150 Feet Ring Road, Rajkot 360005' },
      ],
    },
    {
      match: 'HDFC ERGO',
      bg_color: '#E31E24',
      text_color: '#FFFFFF',
      saod_benefits: 975,
      package_benefits: 499,
      pa_to_owner: 320,
      addresses: [
        { city: 'AHMEDABAD', address: '5th Floor, Shivalik Shilp, Iskcon Cross Road, Ahmedabad 380015' },
        { city: 'SURAT', address: '11th Floor, Swastik Universal, Dumas Road, Surat 395007' },
      ],
    },
    {
      match: 'ICICI Lombard',
      bg_color: '#F37021',
      text_color: '#FFFFFF',
      saod_benefits: 850,
      package_benefits: 550,
      pa_to_owner: 325,
      addresses: [
        { city: 'VADODARA', address: '2nd Floor, Golden Icon, Bird Circle, Vadodara 390007' },
        { city: 'AHMEDABAD', address: '7-9 Zodiac Square, SG Highway, Ahmedabad 380054' },
      ],
    },
    {
      match: 'Digit',
      bg_color: '#222222',
      text_color: '#FFD400',
      saod_benefits: 601,
      package_benefits: 601,
      pa_to_owner: 295,
      addresses: [{ city: 'VADODARA', address: 'Alkapuri Regional Hub, Vadodara 390007' }],
    },
    {
      match: 'Bajaj Allianz',
      bg_color: '#005BAC',
      text_color: '#FFFFFF',
      saod_benefits: 799,
      package_benefits: 499,
      pa_to_owner: 320,
      addresses: [{ city: 'SURAT', address: 'Majura Gate Crossing, Ring Road, Surat 395002' }],
    },
  ];

  const { data: insurers } = await db.from('insurers').select('id, name');
  const canonicalNames = {};
  for (const u of insurerUpdates) {
    const hit = (insurers || []).find((i) => i.name.toLowerCase() === u.match.toLowerCase()) ||
      (insurers || []).find((i) => i.name.toLowerCase().includes(u.match.toLowerCase()));
    if (hit) {
      canonicalNames[u.match] = hit.name;
      await db
        .from('insurers')
        .update({
          bg_color: u.bg_color,
          text_color: u.text_color,
          saod_benefits: u.saod_benefits,
          package_benefits: u.package_benefits,
          pa_to_owner: u.pa_to_owner,
          addresses: u.addresses,
        })
        .eq('id', hit.id);
    }
  }

  console.log('2. Seeding AddOn Rate Matrix & Discount Rules...');
  await db.from('master_addon_rates').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await db.from('master_discount_rules').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  const addonRates = [
    { company_name: canonicalNames['Tata AIG'] || 'Tata AIG', addon_plan: 'ZCE', vehicle_age: 1, rate: 0.52, is_active: true },
    { company_name: canonicalNames['Tata AIG'] || 'Tata AIG', addon_plan: 'ZC', vehicle_age: 1, rate: 0.42, is_active: true },
    { company_name: canonicalNames['HDFC ERGO'] || 'HDFC ERGO', addon_plan: 'ZCE', vehicle_age: 1, rate: 0.58, is_active: true },
    { company_name: canonicalNames['ICICI Lombard'] || 'ICICI Lombard', addon_plan: 'ZCE', vehicle_age: 1, rate: 0.55, is_active: true },
    { company_name: canonicalNames['Digit'] || 'Digit', addon_plan: 'ZCE', vehicle_age: 1, rate: 0.45, is_active: true },
    { company_name: canonicalNames['Bajaj Allianz'] || 'Bajaj Allianz', addon_plan: 'ZCE', vehicle_age: 1, rate: 0.49, is_active: true },
  ];
  await db.from('master_addon_rates').insert(addonRates);

  const discountRules = [
    { company_name: canonicalNames['Tata AIG'] || 'Tata AIG', vehicle_age: 1, min_discount: 65, max_discount: 75, is_active: true },
    { company_name: canonicalNames['HDFC ERGO'] || 'HDFC ERGO', vehicle_age: 1, min_discount: 70, max_discount: 80, is_active: true },
    { company_name: canonicalNames['ICICI Lombard'] || 'ICICI Lombard', vehicle_age: 1, min_discount: 65, max_discount: 78, is_active: true },
    { company_name: canonicalNames['Digit'] || 'Digit', vehicle_age: 1, min_discount: 75, max_discount: 85, is_active: true },
    { company_name: canonicalNames['Bajaj Allianz'] || 'Bajaj Allianz', vehicle_age: 1, min_discount: 70, max_discount: 82, is_active: true },
  ];
  await db.from('master_discount_rules').insert(discountRules);

  console.log('3. Seeding 7 Master Data / Lead records across all stages...');
  await db.from('master_data').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  const leads = [
    {
      allocated_to_user: null,
      registration_no: 'GJ03PD0590',
      date_of_registration: '2025-12-01',
      insurance_due_date: todayISO(0),
      owner_name: 'DARSHITA JITENBHAI HEMANI',
      permanent_address: 'B 201 KEVAL PALACE, RAIYA ROAD, RAJKOT, GUJARAT 360007',
      contact_number: '9428700054',
      chassis_no: 'MA3EJKD1S00819201',
      engine_no: 'K10BN1928374',
      cubic_capacity: 998,
      manufacturer_name: 'Maruti Suzuki',
      model: 'Alto K10',
      variant: 'VXI (O) 1L AGS',
      idv: 479400,
      tariff_rate: 3.191,
      cng_idv: 0,
      fuel_type: 'PETROL',
      insurance_company_name: canonicalNames['Tata AIG'] || 'Tata AIG',
      ncb: 20,
      insurance_type: 'Renewal',
      policy_number: '3101/9928172/00',
      policy_type: 'SAOD',
      previous_year_premium: 8450,
      yom: 2025,
      renewal_status: 'New',
      is_hot: true,
      addon_plan: 'ZCE',
      city: 'RAJKOT',
      vehicle_age: 1,
      remark: 'Requested quote for Zero Dep + Engine Protect',
    },
    {
      allocated_to_user: null,
      registration_no: 'GJ05JV5610',
      date_of_registration: '2025-12-20',
      insurance_due_date: todayISO(4),
      owner_name: 'RAMESHKUMAR MANGALSINGH RAJPUROHIT',
      permanent_address: 'B2/404 PRAMUKH AARANYA, GODADARA, SURAT 394211',
      contact_number: '9825338268',
      cubic_capacity: 1197,
      manufacturer_name: 'MARUTI MOTOR LTD',
      model: 'SWIFT',
      variant: 'VXI AGS',
      idv: 606900,
      tariff_rate: 3.191,
      cng_idv: 0,
      fuel_type: 'PETROL',
      insurance_company_name: canonicalNames['Digit'] || 'Digit',
      ncb: 20,
      insurance_type: 'Renewal',
      policy_number: 'DGT/2025/88172',
      policy_type: 'SAOD',
      previous_year_premium: 9200,
      yom: 2025,
      renewal_status: 'New',
      is_hot: false,
      addon_plan: 'ZCE',
      city: 'SURAT',
      vehicle_age: 1,
    },
    {
      allocated_to_user: 'SAGAR',
      registration_no: 'GJ15CR7355',
      date_of_registration: '2025-12-15',
      insurance_due_date: todayISO(2),
      owner_name: 'MANGESH S GAYKAWAD',
      permanent_address: '906 BUNATPADA, SANJAN, VALSAD, GUJARAT 396150',
      contact_number: '8806213102',
      cubic_capacity: 1197,
      manufacturer_name: 'MARUTI MOTOR LTD',
      model: 'EECO',
      variant: '5 STR AC CNG',
      idv: 456150,
      tariff_rate: 3.191,
      cng_idv: 6000,
      fuel_type: 'PETROL/CNG',
      insurance_company_name: canonicalNames['HDFC ERGO'] || 'HDFC ERGO',
      ncb: 20,
      insurance_type: 'Renewal',
      policy_number: 'HDFC/2311/99102',
      policy_type: 'Package',
      third_party_premium: 3416,
      cng_kit_tp: 60,
      pa_to_owner: 320,
      add_pa_to_owner: true,
      previous_year_premium: 11400,
      yom: 2025,
      renewal_status: 'Positive',
      is_hot: true,
      addon_plan: 'ZCE',
      city: 'VALSAD',
      vehicle_age: 1,
      remark: 'Customer asked for callback tomorrow 11 AM',
    },
    {
      allocated_to_user: 'SAGAR',
      registration_no: 'GJ01KW4421',
      date_of_registration: '2024-11-10',
      insurance_due_date: todayISO(8),
      owner_name: 'PRIYA PATEL',
      permanent_address: '14 NAVRANGPURA, AHMEDABAD, GUJARAT 380009',
      contact_number: '9820011002',
      cubic_capacity: 1497,
      manufacturer_name: 'Hyundai',
      model: 'Creta',
      variant: 'SX(O) IVT',
      idv: 1250000,
      tariff_rate: 3.283,
      fuel_type: 'PETROL',
      insurance_company_name: canonicalNames['ICICI Lombard'] || 'ICICI Lombard',
      ncb: 25,
      insurance_type: 'Renewal',
      policy_number: 'ICICI/2024/55120',
      policy_type: 'Package',
      third_party_premium: 3416,
      pa_to_owner: 325,
      add_pa_to_owner: true,
      yom: 2024,
      renewal_status: 'Quote Sent',
      quoted_company: canonicalNames['Digit'] || 'Digit',
      offered_discount: 80,
      final_premium: 18450,
      is_hot: true,
      addon_plan: 'ZCETRTI',
      city: 'AHMEDABAD',
      vehicle_age: 2,
      remark: 'Shared Digit quote on WhatsApp',
    },
    {
      allocated_to_user: 'SAGAR',
      registration_no: 'GJ06AB9012',
      date_of_registration: '2023-10-05',
      insurance_due_date: todayISO(12),
      owner_name: 'VIKRAM MEHTA',
      permanent_address: 'ALKAPURI, VADODARA, GUJARAT 390007',
      contact_number: '9820011005',
      cubic_capacity: 1199,
      manufacturer_name: 'Tata Motors',
      model: 'Nexon',
      variant: 'XZ+',
      idv: 780000,
      tariff_rate: 3.191,
      fuel_type: 'PETROL',
      insurance_company_name: canonicalNames['Bajaj Allianz'] || 'Bajaj Allianz',
      ncb: 35,
      insurance_type: 'Renewal',
      policy_number: 'BAJAJ/2026/77412',
      policy_type: 'SAOD',
      yom: 2023,
      renewal_status: 'Converted',
      quoted_company: canonicalNames['Bajaj Allianz'] || 'Bajaj Allianz',
      final_premium: 11250,
      cheque_status: 'RECEIVED',
      cheque_received_date: todayISO(-1),
      policy_issuance_status: 'Issued',
      converted_date: todayISO(-1),
      tracking_number: 'BLUEDART-998123',
      city: 'VADODARA',
      vehicle_age: 3,
    },
    {
      allocated_to_user: 'RIYA',
      registration_no: 'GJ18CD7711',
      date_of_registration: '2024-09-20',
      insurance_due_date: todayISO(15),
      owner_name: 'ANANYA IYER',
      permanent_address: 'SECTOR 21, GANDHINAGAR, GUJARAT 382021',
      contact_number: '9820011006',
      cubic_capacity: 1498,
      manufacturer_name: 'Kia',
      model: 'Seltos',
      variant: 'HTX',
      idv: 1120000,
      tariff_rate: 3.283,
      fuel_type: 'DIESEL',
      insurance_company_name: canonicalNames['HDFC ERGO'] || 'HDFC ERGO',
      ncb: 25,
      insurance_type: 'Renewal',
      policy_number: 'PENDING-ISSUE',
      policy_type: 'SAOD',
      yom: 2024,
      renewal_status: 'Converted',
      quoted_company: canonicalNames['HDFC ERGO'] || 'HDFC ERGO',
      final_premium: 14900,
      cheque_status: 'Pending',
      policy_issuance_status: 'Pending',
      converted_date: todayISO(0),
      city: 'GANDHINAGAR',
      vehicle_age: 2,
    },
    {
      allocated_to_user: 'RIYA',
      registration_no: 'GJ03PM1339',
      date_of_registration: '2025-12-18',
      insurance_due_date: todayISO(-5),
      owner_name: 'CHACKO VARGHESE',
      permanent_address: 'MEERANAGAR 4, RAIYA ROAD, RAJKOT 360007',
      contact_number: '9723273619',
      cubic_capacity: 999,
      manufacturer_name: 'MARUTI MOTOR LTD',
      model: 'WAGON R',
      variant: 'ZXI+ AGS',
      idv: 577150,
      tariff_rate: 3.039,
      fuel_type: 'PETROL',
      insurance_company_name: canonicalNames['Digit'] || 'Digit',
      ncb: 20,
      insurance_type: 'Renewal',
      policy_number: 'DGT/2025/11902',
      policy_type: 'SAOD',
      yom: 2025,
      renewal_status: 'Lost',
      city: 'RAJKOT',
      vehicle_age: 1,
      remark: 'Renewed directly with dealer',
    },
  ];

  const normalizedLeads = leads.map((l) => ({
    add_pa_to_owner: false,
    is_hot: false,
    ...l,
  }));
  const { error: mdErr } = await db.from('master_data').insert(normalizedLeads);
  if (mdErr) throw mdErr;

  console.log('4. Seeding 2 sample Clients, Policies & Mobile App Quote Requests...');
  const { data: types } = await db.from('policy_types').select('id, code');
  const carType = (types || []).find((t) => t.code === 'car') || (types || [])[0];

  const { data: u1 } = await db
    .from('users')
    .upsert(
      { full_name: 'Darshita Hemani', mobile_number: '+919428700054', email: 'darshita.h@example.com', is_advisor_client: true },
      { onConflict: 'mobile_number' },
    )
    .select('id')
    .single();

  const { data: u2 } = await db
    .from('users')
    .upsert(
      { full_name: 'Priya Patel', mobile_number: '+919820011002', email: 'priya.patel@example.com', is_advisor_client: true },
      { onConflict: 'mobile_number' },
    )
    .select('id')
    .single();

  if (u1 && carType) {
    const { data: p1 } = await db
      .from('policies')
      .insert({
        user_id: u1.id,
        policy_type_id: carType.id,
        policy_number: '3101/9928172/00',
        insurer_name: canonicalNames['Tata AIG'] || 'Tata AIG',
        due_date: todayISO(10),
        premium_amount: 8450,
        vehicle_reg_no: 'GJ03PD0590',
        vehicle_make: 'Maruti Suzuki',
        vehicle_model: 'Alto K10',
        vehicle_fuel: 'PETROL',
        idv: 479400,
        rto_location: 'RAJKOT (GJ03)',
        source: 'advisor',
        verification_status: 'verified',
      })
      .select('id')
      .single();

    if (p1) {
      await db.from('quote_requests').insert({
        user_id: u1.id,
        policy_id: p1.id,
        status: 'new',
        notes: 'Please share Zero Dep + Engine Protect renewal options for my Alto K10.',
      });
    }
  }

  if (u2) {
    await db.from('quote_requests').insert({
      user_id: u2.id,
      status: 'new',
      notes: 'Looking for comprehensive renewal quote for Hyundai Creta SX(O).',
    });
  }

  console.log('Demo seed complete!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
