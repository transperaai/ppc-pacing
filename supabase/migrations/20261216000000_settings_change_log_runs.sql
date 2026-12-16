-- Ticket #2: settings with four scopes, the change log, and job runs (F-22, F-25, AC-12).
-- Like ticket #1's tables, RLS is on with no policies: only the server (service role,
-- after its own role check) reads or writes them.

-- Clients: a minimal register so settings can be set per client. Ticket #4 fills it
-- from HubSpot (company id, channel deals, AM); ticket #3 owns the test-mode seed.
create type size_band as enum ('small', 'medium', 'large');

create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  size_band size_band,
  channels text[] not null default '{}',
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger clients_updated_at before update on clients
  for each row execute function set_updated_at();

create type setting_scope as enum ('global', 'size_band', 'client', 'client_channel');

-- One row per setting per place it is set. No row = the next scope down applies.
create table settings (
  id bigint generated always as identity primary key,
  key text not null,
  scope setting_scope not null,
  size_band size_band,
  client_id uuid references clients (id) on delete cascade,
  channel text,
  target text not null,
  value jsonb not null,
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now(),
  unique (key, target),
  check (
    (scope = 'global' and size_band is null and client_id is null and channel is null and target = 'global')
    or (scope = 'size_band' and size_band is not null and client_id is null and channel is null and target = 'band:' || size_band)
    or (scope = 'client' and client_id is not null and size_band is null and channel is null and target = 'client:' || client_id)
    or (scope = 'client_channel' and client_id is not null and channel is not null and size_band is null
        and target = 'cc:' || client_id || ':' || channel)
  )
);

create type change_source as enum ('app', 'hubspot', 'system');

-- Append-only: one row per change anywhere in the app. Never updated or deleted.
create table change_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  source change_source not null,
  actor_id uuid references app_users (id),
  actor_name text not null,
  kind text not null,
  action text not null check (action in ('changed', 'removed', 'restored')),
  subject text not null,
  scope_label text not null,
  client_id uuid references clients (id) on delete set null,
  before jsonb,
  after jsonb,
  reason text not null check (length(trim(reason)) > 0),
  setting_key text,
  setting_target jsonb,
  restores_id bigint references change_log (id)
);

create index change_log_at_idx on change_log (at desc);
create index change_log_restores_idx on change_log (restores_id);

-- Job runs (A2): every job writes start, finish, result and record count.
create table runs (
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  result text not null default 'running' check (result in ('running', 'succeeded', 'failed')),
  record_count integer,
  expects_records boolean not null,
  message text,
  is_test boolean not null default false
);

create index runs_started_at_idx on runs (started_at desc);

-- Save (or remove, when p_value is null) a setting at one scope and log it in the
-- same transaction, so a change can never happen without its log row.
create or replace function save_setting(
  p_key text,
  p_scope setting_scope,
  p_size_band size_band,
  p_client_id uuid,
  p_channel text,
  p_target text,
  p_target_json jsonb,
  p_value jsonb,
  p_actor_id uuid,
  p_actor_name text,
  p_reason text,
  p_subject text,
  p_scope_label text,
  p_restores_id bigint
) returns change_log
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_before jsonb;
  v_row change_log;
begin
  select value into v_before from settings where key = p_key and target = p_target for update;

  if p_value is null then
    delete from settings where key = p_key and target = p_target;
  else
    insert into settings (key, scope, size_band, client_id, channel, target, value, updated_by)
    values (p_key, p_scope, p_size_band, p_client_id, p_channel, p_target, p_value, p_actor_id)
    on conflict (key, target) do update
      set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  end if;

  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id,
                          before, after, reason, setting_key, setting_target, restores_id)
  values ('app', p_actor_id, p_actor_name, 'setting',
          case when p_restores_id is not null then 'restored' when p_value is null then 'removed' else 'changed' end,
          p_subject, p_scope_label, p_client_id, v_before, p_value, p_reason, p_key, p_target_json, p_restores_id)
  returning * into v_row;

  return v_row;
end $$;

alter table clients enable row level security;
alter table settings enable row level security;
alter table change_log enable row level security;
alter table runs enable row level security;

revoke all on clients, settings, change_log, runs from anon, authenticated;
revoke update, delete, truncate on change_log from service_role;
revoke execute on function save_setting from public, anon, authenticated;
grant execute on function save_setting to service_role;
