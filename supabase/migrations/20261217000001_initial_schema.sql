-- Migration 1: Initial Schema for Marcus Log (16 tables, indexes, triggers)

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. user_settings
create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Marcus',
  timezone text not null default 'Europe/Berlin',

  -- Nordstern Ziele & Baselines
  baseline_weight_kg numeric(5,2),
  target_weight_kg numeric(5,2) not null default 78.5,
  weight_corridor_min_kg numeric(5,2) default 75.0,
  weight_corridor_max_kg numeric(5,2) default 78.5,
  baseline_ffm_kg numeric(5,2) default 66.43,
  min_ffm_kg numeric(5,2) not null default 66.5,
  baseline_kfa_pct numeric(4,2) default 17.8,
  target_kfa_pct numeric(4,2) not null default 14.0,
  current_ftp_w integer not null default 174,
  target_ftp_w integer not null default 200,
  long_term_ftp_min_w integer default 220,
  long_term_ftp_max_w integer default 230,

  -- Ernährung & Routinen
  kcal_rest_min integer not null default 2050,
  kcal_rest_max integer not null default 2150,
  kcal_strict_floor integer not null default 1950,
  kcal_strength_min integer not null default 2200,
  kcal_strength_max integer not null default 2300,
  kcal_bike_min integer not null default 2400,
  kcal_bike_max integer not null default 2500,
  protein_target_min_g integer not null default 165,
  protein_target_max_g integer not null default 175,
  protein_floor_g integer not null default 160,
  nutrition_routines_json jsonb not null default '{}'::jsonb,
  culinary_preferences_json jsonb not null default '{}'::jsonb,

  -- Küche & Einkauf
  google_keep_list_url text,
  supermarket_name text not null default 'Edeka Matkovic, Höfingen',
  supermarket_aisle_order_json jsonb not null default '[]'::jsonb,

  -- Standort & Rennrad-Engine
  location_label text not null default 'Leonberg, Deutschland',
  location_lat numeric(8,5) not null default 48.79800,
  location_lon numeric(8,5) not null default 9.01300,
  min_ride_hours numeric(3,1) not null default 2.0,
  outdoor_score_threshold integer not null default 70 check (outdoor_score_threshold between 0 and 100),
  sleep_guard_start text not null default '20:00',
  sleep_guard_end text not null default '06:00',

  -- Alltag, Rad-Leitlinien & Gesundheit
  default_weekday_modes_json jsonb not null default '{}'::jsonb,
  bike_guidelines_json jsonb not null default '{}'::jsonb,
  medical_orthopedic_notes text,
  equipment_notes text,
  coach_start_context text,
  theme_preference text not null default 'system' check (theme_preference in ('system', 'light', 'dark')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. exercise_catalog
create table public.exercise_catalog (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null check (category in ('strength_a', 'strength_b', 'core_finisher', 'cooldown', 'alternative')),
  order_index integer not null default 0,
  default_sets integer,
  default_reps_or_duration text not null,
  rest_seconds integer,
  current_load_or_level text,
  target_progression text,
  technique_cues text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category, name)
);

-- 3. daily_context
create table public.daily_context (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  day_mode text not null check (day_mode in ('office', 'home_office', 'family_day')),
  cached_team_funk_json jsonb,
  stoic_mantra text,
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- 4. encrypted_integrations
create table public.encrypted_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('intervals_icu', 'google_calendar', 'icloud_ics', 'apple_health_webhook')),
  encrypted_payload text not null,
  last_synced_at timestamptz,
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'error')),
  error_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- 5. daily_metrics
create table public.daily_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  weight_kg numeric(5,2),
  body_fat_pct numeric(4,2),
  muscle_mass_kg numeric(5,2),
  hrv numeric(6,2),
  resting_hr integer,
  sleep_hours numeric(4,2),
  sleep_quality smallint check (sleep_quality between 1 and 10),
  active_kcal integer,
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- 6. synced_workouts
create table public.synced_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  external_id text not null,
  started_at timestamptz not null,
  sport_type text not null,
  duration_sec integer,
  distance_m numeric(10,2),
  tss numeric(6,2),
  intensity_factor numeric(4,3),
  normalized_power integer,
  avg_watts integer,
  warmup_10m_avg_watts integer,
  avg_hr integer,
  max_hr integer,
  calories integer,
  raw_summary_json jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, external_id)
);

-- 7. weekly_plans
create table public.weekly_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sprint_number integer not null,
  week_id text not null check (week_id ~ '^\d{4}-W\d{2}$'),
  title text not null,
  guidelines_line text,
  status text not null default 'draft' check (status in ('draft', 'active', 'completed')),
  medical_veto_json jsonb,
  joint_findings_json jsonb,
  nutrition_sleep_health_json jsonb,
  review_questions_json jsonb,
  printed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_id)
);

-- 8. planned_sessions
create table public.planned_sessions (
  id uuid primary key default gen_random_uuid(),
  weekly_plan_id uuid not null references public.weekly_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  day_label text not null,
  modality text not null,
  unit_label text not null,
  details_compact text,
  stoic_day_mantra text,
  garmin_params_json jsonb,
  recommended_slot_json jsonb,
  completed boolean not null default false,
  rpe smallint check (rpe between 1 and 10),
  notes text,
  compliance_kcal boolean,
  compliance_protein boolean,
  compliance_no_leftovers boolean,
  linked_workout_id uuid references public.synced_workouts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. coach_sessions
create table public.coach_sessions (
  id uuid primary key default gen_random_uuid(),
  weekly_plan_id uuid references public.weekly_plans(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  step1_statements_json jsonb not null default '[]'::jsonb,
  step2_discussion_json jsonb not null default '[]'::jsonb,
  follow_up_messages_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 10. paper_scans
create table public.paper_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_id text not null,
  weekly_plan_id uuid references public.weekly_plans(id) on delete set null,
  storage_path text not null,
  ocr_result_json jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 11. recipes
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text,
  title text not null,
  cuisine text not null,
  meal_slot text not null check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  prep_minutes integer not null check (prep_minutes >= 0),
  uses_thermomix boolean not null default false,
  family_friendly boolean not null default false,
  low_carb boolean not null default false,
  servings_base numeric(4,1) not null default 1,
  est_kcal integer not null,
  est_protein_g integer not null,
  est_carbs_g integer,
  est_fat_g integer,
  ingredients_json jsonb not null default '[]'::jsonb,
  steps_md text not null default '',
  family_portion_tip text,
  is_favorite boolean not null default false,
  tags_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

-- 12. nutrition_plans
create table public.nutrition_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_id text not null,
  weekly_plan_id uuid references public.weekly_plans(id) on delete set null,
  days_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_id)
);

-- 13. canteen_menus
create table public.canteen_menus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_id text not null,
  valid_from date,
  valid_to date,
  source_type text not null check (source_type in ('weekly_pdf', 'daily_photo', 'text')),
  storage_path text,
  parsed_days_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 14. meal_logs
create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'shake', 'snack')),
  title text not null,
  source text not null check (source in ('quick_preset', 'canteen', 'recipe', 'custom')),
  recipe_id uuid references public.recipes(id) on delete set null,
  est_kcal integer not null default 0,
  est_protein_g integer not null default 0,
  est_carbs_g integer,
  est_fat_g integer,
  created_at timestamptz not null default now()
);

-- 15. shopping_lists
create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  items_json jsonb not null default '[]'::jsonb,
  last_exported_to_keep_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 16. ai_usage_logs
create table public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  model text not null,
  feature text,
  prompt_tokens integer not null default 0,
  output_tokens integer not null default 0,
  estimated_cost_eur numeric(10,6) not null default 0,
  created_at timestamptz not null default now()
);

-- Foreign-key and common-query indexes
create index exercise_catalog_user_cat_order_idx on public.exercise_catalog (user_id, category, order_index);
create index daily_context_user_date_desc_idx on public.daily_context (user_id, date desc);
create index daily_metrics_user_date_desc_idx on public.daily_metrics (user_id, date desc);
create index synced_workouts_user_started_desc_idx on public.synced_workouts (user_id, started_at desc);
create index weekly_plans_user_status_idx on public.weekly_plans (user_id, status);
create index planned_sessions_weekly_plan_id_idx on public.planned_sessions (weekly_plan_id);
create index planned_sessions_user_date_desc_idx on public.planned_sessions (user_id, date desc);
create index planned_sessions_linked_workout_id_idx on public.planned_sessions (linked_workout_id);
create index coach_sessions_weekly_plan_id_idx on public.coach_sessions (weekly_plan_id);
create index coach_sessions_user_created_desc_idx on public.coach_sessions (user_id, created_at desc);
create index paper_scans_user_week_id_idx on public.paper_scans (user_id, week_id);
create index paper_scans_weekly_plan_id_idx on public.paper_scans (weekly_plan_id);
create index recipes_user_favorite_idx on public.recipes (user_id, is_favorite);
create index nutrition_plans_weekly_plan_id_idx on public.nutrition_plans (weekly_plan_id);
create index canteen_menus_user_week_id_idx on public.canteen_menus (user_id, week_id);
create index meal_logs_user_date_desc_idx on public.meal_logs (user_id, date desc);
create index meal_logs_recipe_id_idx on public.meal_logs (recipe_id);
create index shopping_lists_user_status_idx on public.shopping_lists (user_id, status);
create index ai_usage_logs_user_created_desc_idx on public.ai_usage_logs (user_id, created_at desc);

-- updated_at triggers
create trigger set_user_settings_updated_at before update on public.user_settings for each row execute function public.set_updated_at();
create trigger set_exercise_catalog_updated_at before update on public.exercise_catalog for each row execute function public.set_updated_at();
create trigger set_daily_context_updated_at before update on public.daily_context for each row execute function public.set_updated_at();
create trigger set_encrypted_integrations_updated_at before update on public.encrypted_integrations for each row execute function public.set_updated_at();
create trigger set_daily_metrics_updated_at before update on public.daily_metrics for each row execute function public.set_updated_at();
create trigger set_weekly_plans_updated_at before update on public.weekly_plans for each row execute function public.set_updated_at();
create trigger set_planned_sessions_updated_at before update on public.planned_sessions for each row execute function public.set_updated_at();
create trigger set_coach_sessions_updated_at before update on public.coach_sessions for each row execute function public.set_updated_at();
create trigger set_recipes_updated_at before update on public.recipes for each row execute function public.set_updated_at();
create trigger set_nutrition_plans_updated_at before update on public.nutrition_plans for each row execute function public.set_updated_at();
create trigger set_shopping_lists_updated_at before update on public.shopping_lists for each row execute function public.set_updated_at();
