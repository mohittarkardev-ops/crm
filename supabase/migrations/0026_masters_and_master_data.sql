-- =====================================================================
-- Migration 0026: Unified Masters Architecture & 46-Column Master Data
-- =====================================================================
-- 1. public.master_lookups   : Unified lookup master (fuel_type, gst, discount,
--                              addon, policy_coverage, ncb, motor_policy_type,
--                              insurance_type, lead_status)
-- 2. public.master_cities    : City & RTO code master
-- 3. public.insurers         : Extended with brand colors, SAOD/Package benefits,
--                              branch addresses & active status
-- 4. public.master_manufacturers : Vehicle manufacturer master (2W/4W/CW)
-- 5. public.vehicle_catalog  : Extended with variant, cubic_capacity, fuel_type,
--                              seating_capacity
-- 6. public.master_addon_plans : Add-on plan bundles & rates
-- 7. public.master_data      : Full 46-column master data table + extra_data jsonb
-- 8. RBAC permissions        : masters.view, masters.manage
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Unified Lookup Masters Table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_lookups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_type text NOT NULL CHECK (master_type IN (
    'fuel_type',
    'gst',
    'discount',
    'addon',
    'policy_coverage',
    'ncb',
    'motor_policy_type',
    'insurance_type',
    'lead_status'
  )),
  name text NOT NULL,
  code text,
  numeric_value numeric,
  description text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_master_lookups_type_name UNIQUE (master_type, name)
);

CREATE INDEX IF NOT EXISTS idx_master_lookups_type_active
  ON public.master_lookups (master_type, is_active, sort_order, name);

INSERT INTO public.master_lookups (master_type, name, code, numeric_value, sort_order)
VALUES
  -- Fuel Types
  ('fuel_type', 'PETROL', 'PETROL', NULL, 10),
  ('fuel_type', 'DIESEL', 'DIESEL', NULL, 20),
  ('fuel_type', 'PETROL/CNG', 'PETROL_CNG', NULL, 30),
  ('fuel_type', 'CNG', 'CNG', NULL, 40),
  ('fuel_type', 'ELECTRIC', 'EV', NULL, 50),
  ('fuel_type', 'HYBRID', 'HYBRID', NULL, 60),
  ('fuel_type', 'LPG', 'LPG', NULL, 70),

  -- GST Slabs
  ('gst', '5%', 'GST_5', 5, 10),
  ('gst', '12%', 'GST_12', 12, 20),
  ('gst', '18%', 'GST_18', 18, 30),
  ('gst', '28%', 'GST_28', 28, 40),

  -- Discount Slabs
  ('discount', '0%', 'DISC_0', 0, 10),
  ('discount', '10%', 'DISC_10', 10, 20),
  ('discount', '20%', 'DISC_20', 20, 30),
  ('discount', '25%', 'DISC_25', 25, 40),
  ('discount', '30%', 'DISC_30', 30, 50),
  ('discount', '40%', 'DISC_40', 40, 60),
  ('discount', '50%', 'DISC_50', 50, 70),
  ('discount', '60%', 'DISC_60', 60, 80),
  ('discount', '70%', 'DISC_70', 70, 90),
  ('discount', '80%', 'DISC_80', 80, 100),

  -- AddOns
  ('addon', 'Zero Depreciation', 'ZERO_DEP', NULL, 10),
  ('addon', 'Engine Protect', 'ENGINE', NULL, 20),
  ('addon', 'Return to Invoice (RTI)', 'RTI', NULL, 30),
  ('addon', 'Roadside Assistance (RSA)', 'RSA', NULL, 40),
  ('addon', 'Consumables Cover', 'CONSUMABLES', NULL, 50),
  ('addon', 'Key & Lock Replacement', 'KEY_LOCK', NULL, 60),
  ('addon', 'Tyre Protect', 'TYRE', NULL, 70),
  ('addon', 'NCB Protect', 'NCB_PROTECT', NULL, 80),
  ('addon', 'PA to Owner-Driver', 'PA_OWNER', NULL, 90),
  ('addon', 'PA to Unnamed Passenger', 'PA_PASSENGER', NULL, 100),

  -- Policy Coverages
  ('policy_coverage', '1 Yr OD + 1 Yr TP', '1OD_1TP', NULL, 10),
  ('policy_coverage', '1 Yr OD + 3 Yr TP', '1OD_3TP', NULL, 20),
  ('policy_coverage', '3 Yr OD + 3 Yr TP', '3OD_3TP', NULL, 30),
  ('policy_coverage', '1 Yr OD Only (SAOD)', '1OD', NULL, 40),
  ('policy_coverage', '1 Yr TP Only', '1TP', NULL, 50),

  -- NCB Slabs
  ('ncb', '0%', 'NCB_0', 0, 10),
  ('ncb', '20%', 'NCB_20', 20, 20),
  ('ncb', '25%', 'NCB_25', 25, 30),
  ('ncb', '35%', 'NCB_35', 35, 40),
  ('ncb', '45%', 'NCB_45', 45, 50),
  ('ncb', '50%', 'NCB_50', 50, 60),

  -- Motor Policy Types
  ('motor_policy_type', 'SAOD', 'SAOD', NULL, 10),
  ('motor_policy_type', 'Package', 'PACKAGE', NULL, 20),
  ('motor_policy_type', 'Third Party (TP)', 'TP', NULL, 30),

  -- Insurance Types
  ('insurance_type', 'New', 'NEW', NULL, 10),
  ('insurance_type', 'Renewal', 'RENEWAL', NULL, 20),
  ('insurance_type', 'Rollover', 'ROLLOVER', NULL, 30),
  ('insurance_type', 'Used', 'USED', NULL, 40),

  -- Lead / Renewal Statuses
  ('lead_status', 'New', 'NEW', NULL, 10),
  ('lead_status', 'Contacted', 'CONTACTED', NULL, 20),
  ('lead_status', 'Interested', 'INTERESTED', NULL, 30),
  ('lead_status', 'Follow Up', 'FOLLOW_UP', NULL, 40),
  ('lead_status', 'Quote Sent', 'QUOTE_SENT', NULL, 50),
  ('lead_status', 'Converted', 'CONVERTED', NULL, 60),
  ('lead_status', 'Renewed', 'RENEWED', NULL, 70),
  ('lead_status', 'Lost', 'LOST', NULL, 80)
ON CONFLICT (master_type, name) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. Master Cities & RTO Codes
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  rto_code text NOT NULL,
  state text NOT NULL DEFAULT 'Gujarat',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_master_cities_name_code UNIQUE (name, rto_code)
);

CREATE INDEX IF NOT EXISTS idx_master_cities_name ON public.master_cities (name);
CREATE INDEX IF NOT EXISTS idx_master_cities_rto ON public.master_cities (rto_code);

INSERT INTO public.master_cities (name, rto_code, state)
VALUES
  ('AHMEDABAD', 'GJ01', 'Gujarat'),
  ('MAHESANA', 'GJ02', 'Gujarat'),
  ('RAJKOT', 'GJ03', 'Gujarat'),
  ('BHAVNAGAR', 'GJ04', 'Gujarat'),
  ('SURAT', 'GJ05', 'Gujarat'),
  ('VADODARA', 'GJ06', 'Gujarat'),
  ('NADIAD', 'GJ07', 'Gujarat'),
  ('PALANPUR', 'GJ08', 'Gujarat'),
  ('HIMATNAGAR', 'GJ09', 'Gujarat'),
  ('JAMNAGAR', 'GJ10', 'Gujarat'),
  ('JUNAGADH', 'GJ11', 'Gujarat'),
  ('BHUJ', 'GJ12', 'Gujarat'),
  ('SURENDRANAGAR', 'GJ13', 'Gujarat'),
  ('AMRELI', 'GJ14', 'Gujarat'),
  ('VALSAD', 'GJ15', 'Gujarat'),
  ('BHARUCH', 'GJ16', 'Gujarat'),
  ('GODHRA', 'GJ17', 'Gujarat'),
  ('GANDHINAGAR', 'GJ18', 'Gujarat'),
  ('BARDOLI', 'GJ19', 'Gujarat'),
  ('DAHOD', 'GJ20', 'Gujarat'),
  ('NAVSARI', 'GJ21', 'Gujarat'),
  ('ANAND', 'GJ23', 'Gujarat'),
  ('PATAN', 'GJ24', 'Gujarat'),
  ('PORBANDAR', 'GJ25', 'Gujarat'),
  ('VYARA', 'GJ26', 'Gujarat'),
  ('AHMEDABAD EAST', 'GJ27', 'Gujarat'),
  ('SURAT WEST', 'GJ28', 'Gujarat'),
  ('VAPI', 'GJ15', 'Gujarat')
ON CONFLICT (name, rto_code) DO NOTHING;

-- ---------------------------------------------------------------------
-- 3. Extend Insurers (Company Master)
-- ---------------------------------------------------------------------
ALTER TABLE public.insurers
  ADD COLUMN IF NOT EXISTS bg_color text,
  ADD COLUMN IF NOT EXISTS text_color text,
  ADD COLUMN IF NOT EXISTS saod_benefits numeric,
  ADD COLUMN IF NOT EXISTS package_benefits numeric,
  ADD COLUMN IF NOT EXISTS addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- ---------------------------------------------------------------------
-- 4. Master Manufacturers & Model/Variant Catalog Extension
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vehicle_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('2W', '4W', 'CW')),
  make text NOT NULL,
  model text NOT NULL,
  body_type text,
  is_popular boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vehicle_catalog_cat_make ON public.vehicle_catalog (category, make);
CREATE INDEX IF NOT EXISTS idx_vehicle_catalog_model ON public.vehicle_catalog (model);

CREATE TABLE IF NOT EXISTS public.master_manufacturers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('2W', '4W', 'CW')),
  is_popular boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_master_manufacturers_cat_name UNIQUE (category, name)
);

-- Seed manufacturers from existing vehicle_catalog makes (if any)
INSERT INTO public.master_manufacturers (name, category, is_popular)
SELECT make, category, bool_or(is_popular)
FROM public.vehicle_catalog
GROUP BY make, category
ON CONFLICT (category, name) DO NOTHING;

INSERT INTO public.master_manufacturers (name, category, is_popular)
VALUES
  ('MARUTI MOTOR LTD', '4W', true),
  ('Maruti Suzuki', '4W', true),
  ('Hyundai', '4W', true),
  ('Tata Motors', '4W', true),
  ('Mahindra', '4W', true),
  ('Honda', '4W', true),
  ('Toyota', '4W', true),
  ('Kia', '4W', true),
  ('Honda', '2W', true),
  ('Hero MotoCorp', '2W', true),
  ('Bajaj Auto', '2W', true),
  ('TVS Motor', '2W', true),
  ('Royal Enfield', '2W', true),
  ('Suzuki', '2W', true),
  ('Yamaha', '2W', true),
  ('Tata Motors', 'CW', true),
  ('Ashok Leyland', 'CW', true),
  ('Mahindra', 'CW', true),
  ('Eicher', 'CW', true)
ON CONFLICT (category, name) DO NOTHING;

-- Extend vehicle_catalog with Variant & technical specs
ALTER TABLE public.vehicle_catalog
  ADD COLUMN IF NOT EXISTS variant text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cubic_capacity integer,
  ADD COLUMN IF NOT EXISTS fuel_type text,
  ADD COLUMN IF NOT EXISTS seating_capacity integer;

ALTER TABLE public.vehicle_catalog DROP CONSTRAINT IF EXISTS uq_vehicle_catalog_cat_make_model;
ALTER TABLE public.vehicle_catalog DROP CONSTRAINT IF EXISTS uq_vehicle_catalog_cat_make_model_variant;
ALTER TABLE public.vehicle_catalog
  ADD CONSTRAINT uq_vehicle_catalog_cat_make_model_variant UNIQUE (category, make, model, variant);

INSERT INTO public.vehicle_catalog (category, make, model, variant, cubic_capacity, fuel_type, body_type, is_popular, display_order)
VALUES
  ('4W', 'MARUTI MOTOR LTD', 'EECO', '5 STR AC CNG', 1197, 'PETROL/CNG', 'Van', true, 10),
  ('4W', 'MARUTI MOTOR LTD', 'FRONX', 'SIGMA 6AB CNG', 1197, 'PETROL/CNG', 'Crossover SUV', true, 10),
  ('4W', 'MARUTI MOTOR LTD', 'SWIFT', 'VXI', 1197, 'PETROL', 'Hatchback', true, 10),
  ('4W', 'MARUTI MOTOR LTD', 'SWIFT', 'VXI AGS', 1197, 'PETROL', 'Hatchback', true, 10),
  ('4W', 'MARUTI MOTOR LTD', 'WAGON R', 'ZXI+ AGS', 999, 'PETROL', 'Hatchback', true, 10)
ON CONFLICT (category, make, model, variant) DO NOTHING;

-- ---------------------------------------------------------------------
-- 5. Master AddOn Plans
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_addon_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  insurer_id uuid REFERENCES public.insurers (id) ON DELETE SET NULL,
  addons text[] NOT NULL DEFAULT '{}',
  rate numeric,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 6. Separate 46-Column Master Data Table (Ecosystem Single Source of Truth)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Sheet Columns (1..46)
  allocated_to_user text,
  registration_no text NOT NULL,
  date_of_registration date,
  insurance_due_date date,
  owner_name text,
  permanent_address text,
  contact_number text,
  chassis_no text,
  engine_no text,
  cubic_capacity numeric,
  manufacturer_name text,
  model text,
  variant text,
  idv numeric,
  tariff_rate numeric,
  cng_idv numeric,
  fuel_type text,
  insurance_company_name text,
  ncb numeric,
  insurance_type text,
  policy_number text,
  policy_type text,
  electrical_acc numeric DEFAULT 0,
  non_electrical_acc numeric DEFAULT 0,
  third_party_premium numeric DEFAULT 0,
  cng_kit_tp numeric DEFAULT 0,
  pa_to_driver numeric DEFAULT 0,
  pa_to_unnamed_passenger_driver numeric DEFAULT 0,
  pa_to_owner numeric DEFAULT 0,
  previous_year_premium numeric,
  yom integer,
  policy_no_and_code text,
  renewal_status text,
  previous_claim_amount numeric DEFAULT 0,
  previous_ncb numeric DEFAULT 0,
  alternate_mobile text,
  payment_link text,
  is_hot boolean NOT NULL DEFAULT false,
  add_pa_to_owner boolean NOT NULL DEFAULT false,
  discount numeric,
  maximum_discount numeric,
  addon_rate numeric DEFAULT 0,
  addon_plan text,
  fix_premium numeric,
  city text,
  vehicle_age numeric,

  -- Relational & Future-Proof Extensions
  allocated_staff_id uuid REFERENCES public.staff_users (id) ON DELETE SET NULL,
  linked_policy_id uuid REFERENCES public.policies (id) ON DELETE SET NULL,
  linked_user_id uuid REFERENCES public.users (id) ON DELETE SET NULL,
  extra_data jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_data_reg_no ON public.master_data (upper(registration_no));
CREATE INDEX IF NOT EXISTS idx_master_data_due_date ON public.master_data (insurance_due_date);
CREATE INDEX IF NOT EXISTS idx_master_data_contact ON public.master_data (contact_number);
CREATE INDEX IF NOT EXISTS idx_master_data_allocated ON public.master_data (allocated_to_user);
CREATE INDEX IF NOT EXISTS idx_master_data_city ON public.master_data (city);
CREATE INDEX IF NOT EXISTS idx_master_data_status ON public.master_data (renewal_status);

-- ---------------------------------------------------------------------
-- 7. RBAC Permissions & RLS Policies
-- ---------------------------------------------------------------------
INSERT INTO public.role_permissions (role_id, permission)
SELECT r.id, p.key
FROM public.roles r
CROSS JOIN (VALUES ('masters.view'), ('masters.manage')) AS p(key)
WHERE r.name = 'Admin'
ON CONFLICT (role_id, permission) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission)
SELECT r.id, 'masters.view'
FROM public.roles r
WHERE r.name = 'Staff'
ON CONFLICT (role_id, permission) DO NOTHING;

ALTER TABLE public.master_lookups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_manufacturers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_addon_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_data ENABLE ROW LEVEL SECURITY;

-- Read access for authenticated staff with masters.view (or general policy/claim viewers)
DROP POLICY IF EXISTS master_lookups_read ON public.master_lookups;
CREATE POLICY master_lookups_read ON public.master_lookups
  FOR SELECT TO authenticated
  USING (
    (select public.is_staff())
  );

DROP POLICY IF EXISTS master_lookups_write ON public.master_lookups;
CREATE POLICY master_lookups_write ON public.master_lookups
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));

DROP POLICY IF EXISTS master_cities_read ON public.master_cities;
CREATE POLICY master_cities_read ON public.master_cities
  FOR SELECT TO authenticated
  USING ((select public.is_staff()));

DROP POLICY IF EXISTS master_cities_write ON public.master_cities;
CREATE POLICY master_cities_write ON public.master_cities
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));

DROP POLICY IF EXISTS master_manufacturers_read ON public.master_manufacturers;
CREATE POLICY master_manufacturers_read ON public.master_manufacturers
  FOR SELECT TO authenticated
  USING ((select public.is_staff()));

DROP POLICY IF EXISTS master_manufacturers_write ON public.master_manufacturers;
CREATE POLICY master_manufacturers_write ON public.master_manufacturers
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));

DROP POLICY IF EXISTS master_addon_plans_read ON public.master_addon_plans;
CREATE POLICY master_addon_plans_read ON public.master_addon_plans
  FOR SELECT TO authenticated
  USING ((select public.is_staff()));

DROP POLICY IF EXISTS master_addon_plans_write ON public.master_addon_plans;
CREATE POLICY master_addon_plans_write ON public.master_addon_plans
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));

DROP POLICY IF EXISTS master_data_read ON public.master_data;
CREATE POLICY master_data_read ON public.master_data
  FOR SELECT TO authenticated
  USING (
    (select public.has_permission('masters.view'))
    OR (select public.has_permission('masters.manage'))
    OR (select public.is_admin())
  );

DROP POLICY IF EXISTS master_data_write ON public.master_data;
CREATE POLICY master_data_write ON public.master_data
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));
