-- =====================================================================
-- Migration 0027: Tariff Rate Matrices, Lead Workflow & Quotation Engine
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Extend Insurers (PA to Owner default & Brochure Document URL)
-- ---------------------------------------------------------------------
ALTER TABLE public.insurers
  ADD COLUMN IF NOT EXISTS pa_to_owner numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS brochure_url text;

-- ---------------------------------------------------------------------
-- 2. AddOn Rate Matrix (Company x Make x Model x Fuel x Age x Plan x NCB x City)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_addon_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text NOT NULL,
  manufacturer_name text,
  model text,
  segment text,
  fuel_type text,
  vehicle_age integer NOT NULL DEFAULT 0,
  addon_plan text NOT NULL,
  rate numeric NOT NULL DEFAULT 0,
  ncb numeric,
  city text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_addon_rates_lookup
  ON public.master_addon_rates (company_name, addon_plan, vehicle_age, is_active);
CREATE INDEX IF NOT EXISTS idx_master_addon_rates_mfg_model
  ON public.master_addon_rates (manufacturer_name, model);

-- ---------------------------------------------------------------------
-- 3. Discount Rule Matrix (Min–Max OD Discount % by Company/Make/Model/Age/NCB/City)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_discount_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text NOT NULL,
  manufacturer_name text,
  model text,
  segment text,
  fuel_type text,
  vehicle_age integer NOT NULL DEFAULT 0,
  min_discount numeric NOT NULL DEFAULT 0,
  max_discount numeric NOT NULL DEFAULT 0,
  ncb numeric,
  city text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_discount_rules_lookup
  ON public.master_discount_rules (company_name, vehicle_age, is_active);
CREATE INDEX IF NOT EXISTS idx_master_discount_rules_mfg_model
  ON public.master_discount_rules (manufacturer_name, model);

-- ---------------------------------------------------------------------
-- 4. Extend Master Data with Lead, Remark, Quote & Issuance Lifecycle
-- ---------------------------------------------------------------------
ALTER TABLE public.master_data
  ADD COLUMN IF NOT EXISTS remark text,
  ADD COLUMN IF NOT EXISTS segment text,
  ADD COLUMN IF NOT EXISTS gst_percent numeric DEFAULT 18,
  ADD COLUMN IF NOT EXISTS offered_discount numeric,
  ADD COLUMN IF NOT EXISTS quoted_company text,
  ADD COLUMN IF NOT EXISTS final_premium numeric,
  ADD COLUMN IF NOT EXISTS cheque_status text DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS cheque_received_date date,
  ADD COLUMN IF NOT EXISTS policy_issuance_status text DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS converted_date date,
  ADD COLUMN IF NOT EXISTS policy_document_url text,
  ADD COLUMN IF NOT EXISTS tracking_number text;

CREATE INDEX IF NOT EXISTS idx_master_data_issuance
  ON public.master_data (policy_issuance_status, renewal_status);

-- ---------------------------------------------------------------------
-- 5. RLS Policies for Rate Matrices
-- ---------------------------------------------------------------------
ALTER TABLE public.master_addon_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_discount_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS master_addon_rates_read ON public.master_addon_rates;
CREATE POLICY master_addon_rates_read ON public.master_addon_rates
  FOR SELECT TO authenticated
  USING ((select public.is_staff()));

DROP POLICY IF EXISTS master_addon_rates_write ON public.master_addon_rates;
CREATE POLICY master_addon_rates_write ON public.master_addon_rates
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));

DROP POLICY IF EXISTS master_discount_rules_read ON public.master_discount_rules;
CREATE POLICY master_discount_rules_read ON public.master_discount_rules
  FOR SELECT TO authenticated
  USING ((select public.is_staff()));

DROP POLICY IF EXISTS master_discount_rules_write ON public.master_discount_rules;
CREATE POLICY master_discount_rules_write ON public.master_discount_rules
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));
