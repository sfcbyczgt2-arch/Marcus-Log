-- Migration 3: Private Storage Buckets & Per-User Folder RLS

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'paper-scans',
    'paper-scans',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
  ),
  (
    'canteen-uploads',
    'canteen-uploads',
    false,
    15728640,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  )
on conflict (id) do nothing;

create policy "marcus_log_storage_select_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('paper-scans', 'canteen-uploads')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "marcus_log_storage_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('paper-scans', 'canteen-uploads')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "marcus_log_storage_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('paper-scans', 'canteen-uploads')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('paper-scans', 'canteen-uploads')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "marcus_log_storage_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('paper-scans', 'canteen-uploads')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
