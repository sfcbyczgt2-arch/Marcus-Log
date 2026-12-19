-- Migration 5: Autonomous Zero-Touch SecOps (Circuit Breaker Events & Audit Retention Function)

alter table public.security_audit_logs
  drop constraint if exists security_audit_logs_event_type_check;

alter table public.security_audit_logs
  add constraint security_audit_logs_event_type_check
  check (
    event_type in (
      'auth_allowlist_failed',
      'machine_auth_rejected',
      'integration_or_secret_changed',
      'ai_usage_spike',
      'circuit_breaker_tripped',
      'hygiene_cleanup_executed'
    )
  );

create index if not exists idx_security_audit_logs_source_event_created
  on public.security_audit_logs (source, event_type, created_at desc);

grant select, insert, delete on table public.security_audit_logs to service_role;

create or replace function public.purge_expired_security_audit_logs(
  p_retention_days integer default 90
)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_deleted integer := 0;
begin
  if p_retention_days is null or p_retention_days < 30 then
    raise exception 'Retention period must be at least 30 days.';
  end if;

  delete from public.security_audit_logs
  where created_at < (now() - make_interval(days => p_retention_days));

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.purge_expired_security_audit_logs(integer)
  from public, anon, authenticated;
grant execute on function public.purge_expired_security_audit_logs(integer)
  to service_role;
