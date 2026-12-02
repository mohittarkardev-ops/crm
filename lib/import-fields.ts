export type ImportBatchRecord = {
  id: string;
  kind: "legacy_migration" | "import";
  fileName: string | null;
  totalRows: number;
  insertedRows: number;
  updatedRows: number;
  skippedRows: number;
  status: "running" | "done" | "failed" | "undone";
  notes: string | null;
  createdAt: string;
  finishedAt: string | null;
  createdBy: { full_name: string | null } | null;
};

export type TargetFieldDef = {
  key: string;
  label: string;
  required?: boolean;
  type: "text" | "date" | "number" | "category";
  hint?: string;
};

export const MASTER_DATA_IMPORT_FIELDS: TargetFieldDef[] = [
  { key: "registration_no", label: "Registration No.", required: true, type: "text", hint: "e.g. GJ05AB1234" },
  { key: "owner_name", label: "Owner / Customer Name", type: "text" },
  { key: "contact_number", label: "Contact / Mobile Number", type: "text" },
  { key: "alternate_mobile", label: "Alternate Mobile", type: "text" },
  { key: "permanent_address", label: "Permanent Address", type: "text" },
  { key: "city", label: "City / RTO", type: "text", hint: "e.g. SURAT, AHMEDABAD" },
  { key: "manufacturer_name", label: "Manufacturer / Make", type: "text", hint: "e.g. Maruti Suzuki, Hyundai" },
  { key: "model", label: "Model", type: "text", hint: "e.g. Swift, Creta" },
  { key: "variant", label: "Variant", type: "text", hint: "e.g. VXI, SX" },
  { key: "fuel_type", label: "Fuel Type", type: "text", hint: "Petrol, Diesel, CNG, Electric" },
  { key: "date_of_registration", label: "Registration Date", type: "date", hint: "YYYY-MM-DD or DD/MM/YYYY" },
  { key: "yom", label: "Manufacturing Year (YOM)", type: "number", hint: "e.g. 2022" },
  { key: "cubic_capacity", label: "Cubic Capacity (CC)", type: "number" },
  { key: "chassis_no", label: "Chassis Number", type: "text" },
  { key: "engine_no", label: "Engine Number", type: "text" },
  { key: "insurance_company_name", label: "Insurance Company", type: "text" },
  { key: "policy_type", label: "Policy Type", type: "text", hint: "Package, SAOD, TP" },
  { key: "insurance_type", label: "Insurance Type", type: "text", hint: "Renewal, Rollover, New" },
  { key: "policy_number", label: "Policy Number", type: "text" },
  { key: "insurance_due_date", label: "Insurance Due Date", type: "date", hint: "YYYY-MM-DD or DD/MM/YYYY" },
  { key: "idv", label: "IDV (₹)", type: "number" },
  { key: "cng_idv", label: "CNG IDV (₹)", type: "number" },
  { key: "ncb", label: "NCB (%)", type: "number" },
  { key: "previous_ncb", label: "Previous NCB (%)", type: "number" },
  { key: "previous_claim_amount", label: "Previous Claim Amount (₹)", type: "number" },
  { key: "previous_year_premium", label: "Previous Year Premium (₹)", type: "number" },
  { key: "discount", label: "Discount (%)", type: "number" },
  { key: "addon_plan", label: "AddOn Plan", type: "text" },
  { key: "addon_rate", label: "AddOn Rate (%)", type: "number" },
  { key: "fix_premium", label: "Fix / Final Premium (₹)", type: "number" },
  { key: "allocated_to_user", label: "Allocated To (Executive)", type: "text" },
  { key: "renewal_status", label: "Renewal Status", type: "text", hint: "New, Hot, Positive, Quote Sent, Converted, Lost" },
  { key: "remark", label: "Remark / Notes", type: "text" },
  { key: "is_hot", label: "Is Hot (Yes/No)", type: "text" },
];

export const STANDARD_IMPORT_FIELDS = MASTER_DATA_IMPORT_FIELDS;
