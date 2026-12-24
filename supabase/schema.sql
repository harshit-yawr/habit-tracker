-- Gridline isolated schema inside shared Supabase project ("general")
-- All tables are strictly prefixed with gridline_ so unrelated tables are never touched.

create table if not exists public.gridline_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  time_format text not null default '12h' check (time_format in ('12h', '24h')),
  updated_at timestamptz not null default now()
);

create table if not exists public.gridline_habits (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color text not null,
  weekly_goal smallint not null default 7 check (weekly_goal between 1 and 7),
  category text,
  created_at_month text not null,
  archived_at_month text,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.gridline_metrics (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('number', 'time')),
  unit text not null default '',
  step double precision not null default 1 check (step > 0),
  precision smallint not null default 1 check (precision between 0 and 4),
  target double precision,
  direction text not null default 'higher' check (direction in ('higher', 'lower')),
  color text not null,
  created_at_month text not null,
  archived_at_month text,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.gridline_habit_checks (
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null,
  habit_id text not null,
  checked boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, date_key, habit_id)
);

create table if not exists public.gridline_metric_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key text not null,
  metric_id text not null,
  value double precision not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, date_key, metric_id)
);

create index if not exists idx_gridline_habit_checks_user_date
  on public.gridline_habit_checks (user_id, date_key);

create index if not exists idx_gridline_metric_logs_user_date
  on public.gridline_metric_logs (user_id, date_key);

-- Row Level Security (strict per-user ownership on every operation)
alter table public.gridline_preferences enable row level security;
alter table public.gridline_habits enable row level security;
alter table public.gridline_metrics enable row level security;
alter table public.gridline_habit_checks enable row level security;
alter table public.gridline_metric_logs enable row level security;

-- Explicit Data API grants (scoped to authenticated users only; anon has zero access)
revoke all on public.gridline_preferences from anon;
revoke all on public.gridline_habits from anon;
revoke all on public.gridline_metrics from anon;
revoke all on public.gridline_habit_checks from anon;
revoke all on public.gridline_metric_logs from anon;

grant select, insert, update, delete on public.gridline_preferences to authenticated;
grant select, insert, update, delete on public.gridline_habits to authenticated;
grant select, insert, update, delete on public.gridline_metrics to authenticated;
grant select, insert, update, delete on public.gridline_habit_checks to authenticated;
grant select, insert, update, delete on public.gridline_metric_logs to authenticated;

-- RLS policies: gridline_preferences
create policy "gridline_preferences_select" on public.gridline_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "gridline_preferences_insert" on public.gridline_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "gridline_preferences_update" on public.gridline_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "gridline_preferences_delete" on public.gridline_preferences
  for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS policies: gridline_habits
create policy "gridline_habits_select" on public.gridline_habits
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "gridline_habits_insert" on public.gridline_habits
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "gridline_habits_update" on public.gridline_habits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "gridline_habits_delete" on public.gridline_habits
  for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS policies: gridline_metrics
create policy "gridline_metrics_select" on public.gridline_metrics
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "gridline_metrics_insert" on public.gridline_metrics
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "gridline_metrics_update" on public.gridline_metrics
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "gridline_metrics_delete" on public.gridline_metrics
  for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS policies: gridline_habit_checks
create policy "gridline_habit_checks_select" on public.gridline_habit_checks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "gridline_habit_checks_insert" on public.gridline_habit_checks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "gridline_habit_checks_update" on public.gridline_habit_checks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "gridline_habit_checks_delete" on public.gridline_habit_checks
  for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS policies: gridline_metric_logs
create policy "gridline_metric_logs_select" on public.gridline_metric_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "gridline_metric_logs_insert" on public.gridline_metric_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "gridline_metric_logs_update" on public.gridline_metric_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "gridline_metric_logs_delete" on public.gridline_metric_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Enable Realtime postgres_changes on Gridline tables only
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gridline_preferences'
  ) then
    alter publication supabase_realtime add table public.gridline_preferences;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gridline_habits'
  ) then
    alter publication supabase_realtime add table public.gridline_habits;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gridline_metrics'
  ) then
    alter publication supabase_realtime add table public.gridline_metrics;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gridline_habit_checks'
  ) then
    alter publication supabase_realtime add table public.gridline_habit_checks;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gridline_metric_logs'
  ) then
    alter publication supabase_realtime add table public.gridline_metric_logs;
  end if;
end
$$;
