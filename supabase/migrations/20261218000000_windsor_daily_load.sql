-- Ticket #5: the Windsor daily load (F-14, AC-01 to AC-03), Google Ads first.
-- Like the earlier tables, RLS is on with no policies: only the server (service role,
-- after its own role check) reads or writes them. New tables only: nothing here
-- changes clients or channel_deals, which ticket #4 owns.

-- A Windsor ad account confirmed against a channel deal ("linked account"). Ticket #8
-- adds suggestions, confirm, unlink and ignore; until then only the test seed (and the
-- test-mode currency scenario) writes rows. Links live in the app only, never in HubSpot.
create table linked_accounts (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references channel_deals (id) on delete cascade,
  connector text not null,
  account_id text not null,
  account_name text,
  is_test boolean not null default false,
  linked_at timestamptz not null default now(),
  linked_by uuid references app_users (id),
  unique (is_test, connector, account_id)
);

create index linked_accounts_deal_idx on linked_accounts (deal_id);

-- What Windsor reported, per account, day and level. One row per account + day + level
-- + entity, so re-running a load overwrites rather than adds (upsert on that key).
-- Levels: campaign, ad_group, ad. Performance Max has campaign rows only.
create table ad_metrics_daily (
  id bigint generated always as identity primary key,
  deal_id uuid not null references channel_deals (id) on delete cascade,
  client_id uuid not null references clients (id) on delete cascade,
  channel text not null,
  account_id text not null,
  date date not null,
  level text not null check (level in ('campaign', 'ad_group', 'ad')),
  entity_id text not null,
  campaign_id text not null,
  campaign_name text not null,
  campaign_type text,
  campaign_status text,
  ad_group_id text,
  ad_group_name text,
  ad_id text,
  ad_name text,
  currency text not null,
  spend numeric(14, 2) not null,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  conversions numeric(14, 2) not null default 0,
  conversion_value numeric(14, 2) not null default 0,
  -- Share of search impressions lost to budget, 0 to 0.9001 (Google's own cap).
  budget_lost_impression_share numeric(6, 4),
  -- The campaign's budget per day, converted from Windsor's budget_amount for the date range.
  daily_budget numeric(14, 2),
  run_id bigint references runs (id),
  loaded_at timestamptz not null default now(),
  is_test boolean not null default false,
  unique (is_test, account_id, date, level, entity_id)
);

create index ad_metrics_daily_client_idx on ad_metrics_daily (client_id, channel, date);

-- The state of each client channel's feed after the last load: ok, no_data (a check
-- failed, so old figures are out of date) or needs_setup_currency (the account reports
-- in a different currency to the client; nothing is converted or loaded).
create table channel_feeds (
  client_id uuid not null references clients (id) on delete cascade,
  channel text not null,
  state text not null check (state in ('ok', 'no_data', 'needs_setup_currency')),
  reason text,
  -- The newest day with good figures, and when they were loaded.
  last_good_date date,
  last_good_at timestamptz,
  checked_at timestamptz not null default now(),
  run_id bigint references runs (id),
  is_test boolean not null default false,
  primary key (client_id, channel)
);

-- Alerts. Ticket #5 raises No data alerts only; ticket #10 adds the other types, the
-- Alerts log, Mark known and routing. One open alert per client + channel + type.
create table alerts (
  id bigint generated always as identity primary key,
  ref text not null unique,
  type text not null,
  client_id uuid not null references clients (id) on delete cascade,
  channel text,
  account_manager text,
  title text not null,
  detail text not null,
  status text not null default 'open' check (status in ('open', 'known', 'closed')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_reason text,
  run_id bigint references runs (id),
  is_test boolean not null default false
);

create unique index alerts_one_open_idx on alerts (client_id, coalesce(channel, ''), type) where status <> 'closed';
create index alerts_opened_idx on alerts (opened_at desc);

create sequence alert_ref_seq start 1001;

-- Open an alert unless one is already open for the same client + channel + type.
-- Returns the alert and whether it was new, so the caller posts to Slack only once.
create or replace function open_alert(
  p_type text,
  p_prefix text,
  p_client_id uuid,
  p_channel text,
  p_account_manager text,
  p_title text,
  p_detail text,
  p_run_id bigint,
  p_is_test boolean
) returns table (alert_id bigint, alert_ref text, created boolean)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id bigint;
  v_ref text;
begin
  select a.id, a.ref into v_id, v_ref from alerts a
  where a.client_id = p_client_id and coalesce(a.channel, '') = coalesce(p_channel, '') and a.type = p_type and a.status <> 'closed'
  for update;
  if v_id is not null then
    update alerts set detail = p_detail, run_id = p_run_id where id = v_id;
    return query select v_id, v_ref, false;
    return;
  end if;
  insert into alerts (ref, type, client_id, channel, account_manager, title, detail, run_id, is_test)
  values (p_prefix || '-' || nextval('alert_ref_seq'), p_type, p_client_id, p_channel, p_account_manager, p_title, p_detail, p_run_id, p_is_test)
  returning id, ref into v_id, v_ref;
  return query select v_id, v_ref, true;
end $$;

alter table linked_accounts enable row level security;
alter table ad_metrics_daily enable row level security;
alter table channel_feeds enable row level security;
alter table alerts enable row level security;

revoke all on linked_accounts, ad_metrics_daily, channel_feeds, alerts from anon, authenticated;
revoke all on sequence alert_ref_seq from anon, authenticated;
revoke execute on function open_alert from public, anon, authenticated;
grant execute on function open_alert to service_role;
