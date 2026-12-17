-- Migration 2: Strict Row Level Security & Least-Privilege Grants

do $$
declare
  tbl text;
  crud_tables text[] := array[
    'user_settings',
    'exercise_catalog',
    'daily_context',
    'encrypted_integrations',
    'daily_metrics',
    'synced_workouts',
    'weekly_plans',
    'planned_sessions',
    'coach_sessions',
    'paper_scans',
    'recipes',
    'nutrition_plans',
    'canteen_menus',
    'meal_logs',
    'shopping_lists'
  ];
begin
  foreach tbl in array crud_tables loop
    execute format('revoke all on table public.%I from anon, authenticated;', tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated;', tbl);
    execute format('alter table public.%I enable row level security;', tbl);

    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id);',
      tbl || '_select_own', tbl
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id);',
      tbl || '_insert_own', tbl
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);',
      tbl || '_update_own', tbl
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id);',
      tbl || '_delete_own', tbl
    );
  end loop;
end $$;

-- Table 16: ai_usage_logs (read-only for authenticated client; writes strictly via server secret/admin client)
revoke all on table public.ai_usage_logs from anon, authenticated;
grant select on table public.ai_usage_logs to authenticated;
alter table public.ai_usage_logs enable row level security;

create policy ai_usage_logs_select_own
  on public.ai_usage_logs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
