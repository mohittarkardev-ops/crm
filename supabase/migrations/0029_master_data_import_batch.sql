-- Add import_batch_id to master_data so Data Transfer (/import) supports batch tracking & rollback
alter table public.master_data
  add column if not exists import_batch_id uuid references public.import_batches (id) on delete set null;

create index if not exists idx_master_data_import_batch
  on public.master_data (import_batch_id)
  where import_batch_id is not null;

comment on column public.master_data.import_batch_id is 'The Data Transfer import batch that created this master_data row.';
