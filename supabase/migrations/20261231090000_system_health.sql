-- Ticket #23: system health, report a problem and the emergency cut-off (maintenance kit
-- A10, A13, A17, A20, A24). Additive only: three new tables, two functions, and the
-- HTTP log may now record OpenRouter calls (the cut-off disables the AI key there).

-- One row: is the app paused (emergency cut-off), who did it, what happened to each key,
-- and the time before which every sign-in no longer counts. test_faults lets test mode
-- make a fake tool fail (System health → Health checks), e.g. 'hubspot_down'.
create table if not exists system_state (
  id int primary key default 1 check (id = 1),
  paused boolean not null default false,
  paused_at timestamptz,
  paused_by uuid references app_users(id),
  paused_by_name text,
  paused_in_test_mode boolean not null default false,
  keys jsonb not null default '[]'::jsonb,
  signed_out_before timestamptz,
  resumed_at timestamptz,
  resumed_by_name text,
  test_faults text[] not null default '{}'
);
insert into system_state (id) values (1) on conflict (id) do nothing;
alter table system_state enable row level security;

-- Report a problem (F-26): one row per report. The reference is REQ- and the id, padded to 4.
create table if not exists problem_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references app_users(id),
  user_name text not null,
  page_url text not null,
  page_title text,
  message text not null,
  version text not null,
  recent_errors jsonb not null default '[]'::jsonb,
  from_slack boolean not null default false,
  router_status text,
  is_test boolean not null default false
);
alter table problem_reports enable row level security;

-- Results of the checks that run outside the app (backups, the test suite, vendor usage),
-- written by GitHub Actions or the scripts in scripts/maintenance, read by System health.
create table if not exists health_checks (
  id bigint generated always as identity primary key,
  check_name text not null,
  status text not null check (status in ('green', 'amber', 'red')),
  detail text not null,
  data jsonb,
  checked_at timestamptz not null default now(),
  is_test boolean not null default false
);
create index if not exists health_checks_latest on health_checks (check_name, is_test, checked_at desc);
alter table health_checks enable row level security;

-- Sign everyone out: ends every Supabase session (refresh tokens go with them). Server only.
create or replace function cut_off_sessions() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from auth.sessions;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function cut_off_sessions() from public, anon, authenticated;
grant execute on function cut_off_sessions() to service_role;

-- Database size for the capacity check (A24).
create or replace function app_database_size() returns bigint
language sql stable security definer set search_path = '' as $$ select pg_database_size(current_database()) $$;
revoke all on function app_database_size() from public, anon, authenticated;
grant execute on function app_database_size() to service_role;

alter table outbound_calls drop constraint if exists outbound_calls_service_check;
alter table outbound_calls add constraint outbound_calls_service_check check (service in ('hubspot', 'windsor', 'slack', 'router', 'openrouter'));
