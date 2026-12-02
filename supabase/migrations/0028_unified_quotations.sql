-- =====================================================================
-- Migration 0028: Unified Live Quotations Table (CRM <-> Mobile App)
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_number text UNIQUE NOT NULL,
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('draft', 'sent', 'revised', 'accepted', 'expired')),

  -- Ecosystem Links (any combination)
  quote_request_id uuid REFERENCES public.quote_requests (id) ON DELETE SET NULL,
  lead_id uuid REFERENCES public.master_data (id) ON DELETE SET NULL,
  user_id uuid REFERENCES public.users (id) ON DELETE SET NULL,
  policy_id uuid REFERENCES public.policies (id) ON DELETE SET NULL,
  created_by_staff_id uuid REFERENCES public.staff_users (id) ON DELETE SET NULL,

  -- Customer & Vehicle Snapshot
  customer_name text,
  customer_mobile text,
  customer_address text,
  registration_no text,
  manufacturer_name text,
  model text,
  variant text,
  fuel_type text,
  policy_type text NOT NULL DEFAULT 'SAOD',
  addon_plan text,
  due_date date,

  -- Insurer Branding Snapshot
  company_name text NOT NULL,
  company_logo_url text,
  company_bg_color text,
  company_text_color text,

  -- Live Schedule of Premium
  idv numeric NOT NULL DEFAULT 0,
  cng_idv numeric NOT NULL DEFAULT 0,
  tariff_rate numeric NOT NULL DEFAULT 0,
  basic_od_premium numeric NOT NULL DEFAULT 0,
  cng_kit_od numeric NOT NULL DEFAULT 0,
  discount_percent numeric NOT NULL DEFAULT 0,
  discount_amount numeric NOT NULL DEFAULT 0,
  gross_od_premium numeric NOT NULL DEFAULT 0,
  ncb_percent numeric NOT NULL DEFAULT 0,
  ncb_amount numeric NOT NULL DEFAULT 0,
  final_od_premium numeric NOT NULL DEFAULT 0,
  addon_rate_percent numeric NOT NULL DEFAULT 0,
  addon_premium numeric NOT NULL DEFAULT 0,
  fixed_benefit numeric NOT NULL DEFAULT 0,
  tp_and_accessories_total numeric NOT NULL DEFAULT 0,
  subtotal_before_gst numeric NOT NULL DEFAULT 0,
  gst_percent numeric NOT NULL DEFAULT 18,
  gst_amount numeric NOT NULL DEFAULT 0,
  final_payable_premium numeric NOT NULL DEFAULT 0,

  -- Coverages & Notes
  coverages text[] NOT NULL DEFAULT '{}',
  notes text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quotations_quote_request ON public.quotations (quote_request_id);
CREATE INDEX IF NOT EXISTS idx_quotations_lead ON public.quotations (lead_id);
CREATE INDEX IF NOT EXISTS idx_quotations_user ON public.quotations (user_id);

-- RLS Policies
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS quotations_staff_all ON public.quotations;
CREATE POLICY quotations_staff_all ON public.quotations
  FOR ALL TO authenticated
  USING ((select public.is_staff()))
  WITH CHECK ((select public.is_staff()));

DROP POLICY IF EXISTS quotations_user_select_own ON public.quotations;
CREATE POLICY quotations_user_select_own ON public.quotations
  FOR SELECT TO authenticated
  USING (user_id = (select public.current_user_id()));

-- Add to Realtime publication so customer app receives live edits instantly
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'quotations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.quotations;
  END IF;
END $$;
