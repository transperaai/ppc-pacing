-- Ticket #3: test mode and seeded pilot data (F-29, maintenance kit A8).
-- Like the earlier tables, RLS is on with no policies: only the server (service role,
-- after its own role check) reads or writes them.

-- Clients: what HubSpot holds at client level (ticket #4 fills these for real clients).
alter table clients
  add column account_manager text,
  add column total_budget numeric(12, 2),
  add column currency text not null default 'AUD',
  add column hubspot_company_id text;

create type ppc_status as enum ('active', 'paused', 'ended');

-- Channel deal level: one Performance Pipeline deal per channel. A deal whose
-- Performance Channel is empty or "Other" has channel null: it needs setup and isn't paced.
create table channel_deals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients (id) on delete cascade,
  hubspot_deal_id text,
  deal_name text not null,
  channel text check (channel in ('google_ads', 'meta', 'microsoft', 'linkedin', 'tiktok', 'pinterest', 'reddit', 'chatgpt')),
  monthly_budget numeric(12, 2),
  ppc_status ppc_status not null default 'active',
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index channel_deals_client_idx on channel_deals (client_id);

create trigger channel_deals_updated_at before update on channel_deals
  for each row execute function set_updated_at();

-- The HTTP log: every call to HubSpot, Windsor or Slack, real or answered by a saved
-- fake. Append-only. Credentials are never stored (the server hides them in the URL).
create table outbound_calls (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  service text not null check (service in ('hubspot', 'windsor', 'slack')),
  method text not null,
  url text not null,
  purpose text not null,
  request_body jsonb,
  status integer,
  response_body jsonb,
  fake boolean not null,
  test_mode boolean not null,
  error text,
  replay_of bigint references outbound_calls (id),
  actor_id uuid references app_users (id),
  -- Test mode can never record a real call.
  check (not test_mode or fake)
);

create index outbound_calls_at_idx on outbound_calls (id desc);

-- Load (or reset) the test seed in one transaction: every test client goes, with its
-- channel deals and client settings (cascade), then the seed is written again with its
-- fixed ids. Real clients are never touched.
create or replace function load_test_seed(p_clients jsonb, p_deals jsonb)
returns table (clients integer, deals integer)
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from clients where is_test;

  insert into clients (id, name, size_band, channels, is_test, account_manager, total_budget, currency, hubspot_company_id)
  select c.id, c.name, c.size_band, c.channels, true, c.account_manager, c.total_budget, c.currency, c.hubspot_company_id
  from jsonb_to_recordset(p_clients) as c(
    id uuid, name text, size_band size_band, channels text[], account_manager text,
    total_budget numeric, currency text, hubspot_company_id text
  );

  insert into channel_deals (id, client_id, hubspot_deal_id, deal_name, channel, monthly_budget, ppc_status, is_test)
  select d.id, d.client_id, d.hubspot_deal_id, d.deal_name, d.channel, d.monthly_budget, d.ppc_status, true
  from jsonb_to_recordset(p_deals) as d(
    id uuid, client_id uuid, hubspot_deal_id text, deal_name text, channel text,
    monthly_budget numeric, ppc_status ppc_status
  );

  return query select
    (select count(*)::integer from clients where is_test),
    (select count(*)::integer from channel_deals where is_test);
end $$;

alter table channel_deals enable row level security;
alter table outbound_calls enable row level security;

revoke all on channel_deals, outbound_calls from anon, authenticated;
revoke update, delete, truncate on outbound_calls from service_role;
revoke execute on function load_test_seed from public, anon, authenticated;
grant execute on function load_test_seed to service_role;
