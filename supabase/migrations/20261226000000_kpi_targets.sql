-- Ticket #17: KPI targets and KPI alerts (F-17, F-18; AC-07).
-- Additive: two new tables and one function. KPI alerts use ticket #10's alerts table
-- (type kpi_<kpi>, so one alert per client + channel + KPI) and nothing else changes.
--
-- - kpi_clients: each client's type (Lead gen, Ecommerce, Awareness, Custom).
-- - kpi_targets: per client and scope (a channel, or 'overall' for the whole client),
--   the KPIs switched on, each with a target or none (compared with its own 4-week
--   average), and which one is the main KPI.
-- - save_kpi_setup(): replaces one client's KPI setup and writes its change-log lines in
--   one transaction, so every change is recorded with who, when, old, new and reason.
-- Test clients' rows go with them when the seed is reset (cascade).

create table kpi_clients (
  client_id uuid primary key references clients (id) on delete cascade,
  client_type text check (client_type in ('lead_gen', 'ecommerce', 'awareness', 'custom')),
  is_test boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references app_users (id)
);

create table kpi_targets (
  id bigint generated always as identity primary key,
  client_id uuid not null references clients (id) on delete cascade,
  scope text not null check (scope in ('overall', 'google_ads', 'meta', 'microsoft', 'linkedin', 'tiktok', 'pinterest', 'reddit', 'chatgpt')),
  kpi text not null check (kpi in ('cpa', 'roas', 'cpm', 'cpc', 'ctr', 'conv', 'cvr', 'value', 'islost', 'freq')),
  -- Null: no target, so the KPI is compared with its own 4-week average only.
  target numeric(16, 4) check (target is null or target > 0),
  is_main boolean not null default false,
  is_test boolean not null default false,
  unique (client_id, scope, kpi)
);

create unique index kpi_targets_one_main_idx on kpi_targets (client_id, scope) where is_main;
create index kpi_targets_world_idx on kpi_targets (is_test);

-- Replace one client's KPI setup. p_rows: [{scope, kpi, target, is_main}]. p_logs: the
-- change-log lines [{subject, scope_label, before, after}] (empty when the test seed writes it).
create or replace function save_kpi_setup(
  p_client_id uuid,
  p_client_type text,
  p_rows jsonb,
  p_logs jsonb,
  p_actor_id uuid,
  p_actor_name text,
  p_reason text,
  p_is_test boolean
) returns setof bigint
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform 1 from clients where id = p_client_id for update;

  insert into kpi_clients (client_id, client_type, is_test, updated_at, updated_by)
  values (p_client_id, p_client_type, p_is_test, now(), p_actor_id)
  on conflict (client_id) do update set client_type = excluded.client_type, updated_at = now(), updated_by = excluded.updated_by;

  delete from kpi_targets where client_id = p_client_id;
  insert into kpi_targets (client_id, scope, kpi, target, is_main, is_test)
  select p_client_id, r.scope, r.kpi, r.target, coalesce(r.is_main, false), p_is_test
  from jsonb_to_recordset(p_rows) as r(scope text, kpi text, target numeric, is_main boolean);

  return query
  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  select 'app', p_actor_id, p_actor_name, 'kpi', 'changed', l.subject, l.scope_label, p_client_id, to_jsonb(l.before), to_jsonb(l.after), p_reason
  from jsonb_to_recordset(p_logs) as l(subject text, scope_label text, before text, after text)
  returning id;
end $$;

alter table kpi_clients enable row level security;
alter table kpi_targets enable row level security;

revoke all on kpi_clients, kpi_targets from anon, authenticated;
revoke execute on function save_kpi_setup from public, anon, authenticated;
grant execute on function save_kpi_setup to service_role;

-- KPI readings need each client channel's campaign figures per day for the last six weeks
-- or so. Added up here, one row per client channel with its days as JSON, so a page load
-- reads a few hundred rows rather than every campaign day.
create or replace function kpi_daily_figures(p_is_test boolean, p_from date)
returns table (client_id uuid, channel text, days jsonb)
language sql
stable
security invoker
set search_path = public
as $$
  with d as (
    select m.client_id, m.channel, m.date,
      round(sum(m.spend), 2) as spend,
      sum(m.impressions) as impressions,
      sum(m.clicks) as clicks,
      round(sum(m.conversions), 2) as conversions,
      round(sum(m.conversion_value), 2) as value,
      coalesce(sum(m.budget_lost_impression_share * m.impressions) filter (where m.budget_lost_impression_share is not null and m.impressions > 0), 0) as lost_weighted,
      coalesce(sum(m.impressions) filter (where m.budget_lost_impression_share is not null and m.impressions > 0), 0) as lost_impressions,
      coalesce(sum(m.frequency * m.impressions) filter (where m.frequency is not null and m.frequency > 0 and m.impressions > 0), 0) as freq_weighted,
      coalesce(sum(m.impressions) filter (where m.frequency is not null and m.frequency > 0 and m.impressions > 0), 0) as freq_impressions
    from ad_metrics_daily m
    where m.is_test = p_is_test and m.level = 'campaign' and m.date >= p_from
    group by m.client_id, m.channel, m.date
  )
  select d.client_id, d.channel,
    jsonb_agg(jsonb_build_object(
      'date', d.date, 'spend', d.spend, 'impressions', d.impressions, 'clicks', d.clicks, 'conversions', d.conversions, 'value', d.value,
      'lostWeighted', d.lost_weighted, 'lostImpressions', d.lost_impressions, 'freqWeighted', d.freq_weighted, 'freqImpressions', d.freq_impressions
    ) order by d.date)
  from d
  group by d.client_id, d.channel;
$$;

revoke execute on function kpi_daily_figures from public, anon, authenticated;
grant execute on function kpi_daily_figures to service_role;
