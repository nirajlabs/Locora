-- Apply auth_profiles.sql first.

alter table public.vendors
  add column if not exists document_url text,
  add column if not exists id_document_url text;

grant select, insert, update on public.vendors to authenticated;

drop policy if exists vendors_update_own_pending on public.vendors;
create policy vendors_update_own_pending
  on public.vendors
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and status = 'PENDING_VERIFICATION'
  )
  with check (
    (select auth.uid()) = user_id
    and status = 'PENDING_VERIFICATION'
  );

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'vendor-docs',
  'vendor-docs',
  true,
  1048576,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists vendor_docs_insert_own on storage.objects;
create policy vendor_docs_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'vendor-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists vendor_docs_delete_own on storage.objects;
create policy vendor_docs_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'vendor-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
