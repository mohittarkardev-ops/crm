-- Printing & Postage Dispatch Tracking System
-- Auto-populated from /claim submissions, managed in /dispatch, tracked at /track/[code] and Mobile App

CREATE TABLE IF NOT EXISTS public.postage_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code text UNIQUE NOT NULL,
  claim_id uuid REFERENCES public.claims(id) ON DELETE SET NULL,
  policy_id uuid REFERENCES public.policies(id) ON DELETE SET NULL,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  registration_no text NOT NULL,
  policy_number text,
  insurer_name text,
  vehicle_label text,
  recipient_name text NOT NULL,
  recipient_mobile text,
  shipping_address text,
  shipping_city text,
  shipping_state text,
  shipping_pincode text,
  address_confirmed boolean NOT NULL DEFAULT false,
  service_type text NOT NULL DEFAULT 'India Post - Speed Post',
  consignment_no text,
  dispatch_status text NOT NULL DEFAULT 'pending_print',
  printed_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  status_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  remarks text,
  claimed_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_postage_dispatches_claim ON public.postage_dispatches (claim_id);
CREATE INDEX IF NOT EXISTS idx_postage_dispatches_user ON public.postage_dispatches (user_id);
CREATE INDEX IF NOT EXISTS idx_postage_dispatches_reg ON public.postage_dispatches (registration_no);
CREATE INDEX IF NOT EXISTS idx_postage_dispatches_status ON public.postage_dispatches (dispatch_status);
CREATE INDEX IF NOT EXISTS idx_postage_dispatches_code ON public.postage_dispatches (tracking_code);
CREATE INDEX IF NOT EXISTS idx_postage_dispatches_consignment ON public.postage_dispatches (consignment_no);

ALTER TABLE public.postage_dispatches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS postage_dispatches_staff_all ON public.postage_dispatches;
CREATE POLICY postage_dispatches_staff_all ON public.postage_dispatches
  FOR ALL TO authenticated
  USING ((select public.is_staff()))
  WITH CHECK ((select public.is_staff()));

DROP POLICY IF EXISTS postage_dispatches_customer_read ON public.postage_dispatches;
CREATE POLICY postage_dispatches_customer_read ON public.postage_dispatches
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.postage_dispatches;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN OTHERS THEN NULL;
END $$;
