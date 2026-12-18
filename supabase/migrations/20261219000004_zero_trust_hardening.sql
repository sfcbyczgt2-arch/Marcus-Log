-- Migration 4: Zero-Trust Hardening (Append-Only Security Audit Log & Strict Upload Limits)

create table public.security_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (
    event_type in (
      'auth_allowlist_failed',
      'machine_auth_rejected',
      'integration_or_secret_changed',
      'ai_usage_spike'
    )
  ),
  severity text not null default 'warn' check (severity in ('info', 'warn', 'critical')),
  source text not null check (char_length(source) between 1 and 64),
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_security_audit_logs_user_created
  on public.security_audit_logs (user_id, created_at desc);

create index idx_security_audit_logs_event_created
  on public.security_audit_logs (event_type, created_at desc);

-- Strictly append-only: no UPDATE or DELETE grants or policies for anon or authenticated
revoke all on table public.security_audit_logs from anon, authenticated;
grant select, insert on table public.security_audit_logs to authenticated;
alter table public.security_audit_logs enable row level security;

create policy security_audit_logs_select_own
  on public.security_audit_logs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy security_audit_logs_insert_own
  on public.security_audit_logs
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- Tighten Storage Bucket Limits per Zero-Trust §5 (Photos max 5 MB, PDFs max 10 MB, JPEG/PNG/PDF only)
update storage.buckets
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png']
where id = 'paper-scans';

update storage.buckets
set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
where id = 'canteen-uploads';
