-- Gridline simple PIN-protected schema inside Supabase project ("general").
-- No email/password sign-up required; frontend asks once for a 4-6 digit PIN and
-- sends it in the x-gridline-pin header. Realtime Broadcast syncs devices instantly.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create table if not exists private.gridline_config (
  id smallint primary key check (id = 1),
  pin_hash text not null,
  updated_at timestamptz not null default now()
);
revoke all on private.gridline_config from public, anon, authenticated;

create or replace function private.gridline_hash_pin(pin text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select encode(extensions.digest(convert_to('gridline:v1:' || coalesce(pin, ''), 'UTF8'), 'sha256'), 'hex');
$$;

create or replace function private.gridline_has_valid_pin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  hdr text;
  supplied text;
  stored_hash text;
begin
  select pin_hash into stored_hash from private.gridline_config where id = 1;
  if stored_hash is null then
    return false;
  end if;
  hdr := current_setting('request.headers', true);
  if hdr is null or hdr = '' then
    return false;
  end if;
  supplied := hdr::json->>'x-gridline-pin';
  if supplied is null or supplied = '' then
    return false;
  end if;
  return private.gridline_hash_pin(supplied) = stored_hash;
end;
$$;

revoke all on function private.gridline_hash_pin(text) from public;
grant execute on function private.gridline_has_valid_pin() to anon, authenticated;

create or replace function public.gridline_pin_status()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(select 1 from private.gridline_config where id = 1);
$$;

create or replace function public.gridline_setup_pin(new_pin text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new_pin is null or char_length(trim(new_pin)) < 4 or char_length(trim(new_pin)) > 12 then
    raise exception 'PIN must be between 4 and 12 characters.';
  end if;
  if exists(select 1 from private.gridline_config where id = 1) then
    raise exception 'PIN is already configured.';
  end if;
  insert into private.gridline_config (id, pin_hash)
  values (1, private.gridline_hash_pin(trim(new_pin)));
  return true;
end;
$$;

create or replace function public.gridline_verify_pin(pin text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(
    select 1 from private.gridline_config
    where id = 1 and pin_hash = private.gridline_hash_pin(trim(coalesce(pin, '')))
  );
$$;

create or replace function public.gridline_change_pin(old_pin text, new_pin text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new_pin is null or char_length(trim(new_pin)) < 4 or char_length(trim(new_pin)) > 12 then
    raise exception 'New PIN must be between 4 and 12 characters.';
  end if;
  if not exists(
    select 1 from private.gridline_config
    where id = 1 and pin_hash = private.gridline_hash_pin(trim(coalesce(old_pin, '')))
  ) then
    return false;
  end if;
  update private.gridline_config
  set pin_hash = private.gridline_hash_pin(trim(new_pin)), updated_at = now()
  where id = 1;
  return true;
end;
$$;

grant execute on function public.gridline_pin_status() to anon, authenticated;
grant execute on function public.gridline_setup_pin(text) to anon, authenticated;
grant execute on function public.gridline_verify_pin(text) to anon, authenticated;
grant execute on function public.gridline_change_pin(text, text) to anon, authenticated;

create table if not exists public.gridline_preferences (
  id smallint primary key check (id = 1),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  time_format text not null default '12h' check (time_format in ('12h', '24h')),
  updated_at timestamptz not null default now()
);

create table if not exists public.gridline_habits (
  id text primary key,
  name text not null,
  color text not null,
  weekly_goal smallint not null default 7 check (weekly_goal between 1 and 7),
  category text,
  created_at_month text not null,
  archived_at_month text,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.gridline_metrics (
  id text primary key,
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
  updated_at timestamptz not null default now()
);

create table if not exists public.gridline_habit_checks (
  date_key text not null,
  habit_id text not null,
  checked boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (date_key, habit_id)
);

create table if not exists public.gridline_metric_logs (
  date_key text not null,
  metric_id text not null,
  value double precision not null,
  updated_at timestamptz not null default now(),
  primary key (date_key, metric_id)
);

alter table public.gridline_preferences enable row level security;
alter table public.gridline_habits enable row level security;
alter table public.gridline_metrics enable row level security;
alter table public.gridline_habit_checks enable row level security;
alter table public.gridline_metric_logs enable row level security;

grant select, insert, update, delete on public.gridline_preferences to anon, authenticated;
grant select, insert, update, delete on public.gridline_habits to anon, authenticated;
grant select, insert, update, delete on public.gridline_metrics to anon, authenticated;
grant select, insert, update, delete on public.gridline_habit_checks to anon, authenticated;
grant select, insert, update, delete on public.gridline_metric_logs to anon, authenticated;

create policy "gridline_preferences_pin" on public.gridline_preferences
  for all to anon, authenticated
  using (private.gridline_has_valid_pin())
  with check (private.gridline_has_valid_pin());

create policy "gridline_habits_pin" on public.gridline_habits
  for all to anon, authenticated
  using (private.gridline_has_valid_pin())
  with check (private.gridline_has_valid_pin());

create policy "gridline_metrics_pin" on public.gridline_metrics
  for all to anon, authenticated
  using (private.gridline_has_valid_pin())
  with check (private.gridline_has_valid_pin());

create policy "gridline_habit_checks_pin" on public.gridline_habit_checks
  for all to anon, authenticated
  using (private.gridline_has_valid_pin())
  with check (private.gridline_has_valid_pin());

create policy "gridline_metric_logs_pin" on public.gridline_metric_logs
  for all to anon, authenticated
  using (private.gridline_has_valid_pin())
  with check (private.gridline_has_valid_pin());

create table if not exists public.gridline_backup (
  id smallint primary key check (id = 1),
  snapshot jsonb not null,
  habit_count integer not null default 0,
  check_day_count integer not null default 0,
  metric_day_count integer not null default 0,
  backed_up_at timestamptz not null default now()
);

alter table public.gridline_backup enable row level security;
grant select, insert, update, delete on public.gridline_backup to anon, authenticated;

create policy "gridline_backup_pin" on public.gridline_backup
  for all to anon, authenticated
  using (private.gridline_has_valid_pin())
  with check (private.gridline_has_valid_pin());
