-- 1. Add Zone ('A' | 'B') to master_cities for IRDA Tariff Rate lookup
ALTER TABLE public.master_cities
  ADD COLUMN IF NOT EXISTS zone text NOT NULL DEFAULT 'B';

UPDATE public.master_cities
SET zone = 'A'
WHERE upper(trim(name)) IN (
  'AHMEDABAD', 'MUMBAI', 'DELHI', 'NEW DELHI', 'KOLKATA',
  'CHENNAI', 'BENGALURU', 'BANGALORE', 'HYDERABAD', 'PUNE'
);

-- 2. Introduce IDV Master (Make, Model & Variant, 1st Year IDV)
CREATE TABLE IF NOT EXISTS public.master_idvs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  make text NOT NULL,
  model_variant text NOT NULL,
  first_year_idv numeric NOT NULL,
  cubic_capacity integer,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_master_idvs_unique
  ON public.master_idvs (lower(trim(make)), lower(trim(model_variant)));

CREATE INDEX IF NOT EXISTS idx_master_idvs_make
  ON public.master_idvs (make, is_active);

ALTER TABLE public.master_idvs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS master_idvs_read ON public.master_idvs;
CREATE POLICY master_idvs_read ON public.master_idvs
  FOR SELECT TO authenticated
  USING ((select public.is_staff()));

DROP POLICY IF EXISTS master_idvs_write ON public.master_idvs;
CREATE POLICY master_idvs_write ON public.master_idvs
  FOR ALL TO authenticated
  USING ((select public.has_permission('masters.manage')) OR (select public.is_admin()))
  WITH CHECK ((select public.has_permission('masters.manage')) OR (select public.is_admin()));
