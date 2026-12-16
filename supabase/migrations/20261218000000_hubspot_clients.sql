-- Ticket #4: clients from HubSpot (F-01, F-04, F-05; AC-04, AC-18).
-- Like the earlier tables, RLS is on with no policies: only the server (service role,
-- after its own role check) reads or writes them. Nothing here deletes a client or a
-- channel deal: leaving HubSpot is a flag, so history is always kept.

-- Client level: HubSpot's PPC Status, the app-only mute, and removal / merge flags.
alter table clients
  add column ppc_status ppc_status not null default 'active',
  add column mute_until date,
  add column removed_in_hubspot_at timestamptz,
  add column removed_reason text check (removed_reason in ('deleted', 'left_pipeline', 'company_deleted', 'merged')),
  add column removal_reported_at timestamptz,
  add column merged_into uuid references clients (id);

create unique index clients_hubspot_company_uq on clients (is_test, hubspot_company_id)
  where hubspot_company_id is not null and merged_into is null;

-- Channel deal level: the deal's Account Manager, its Performance Channel as typed, and removal flags.
alter table channel_deals
  add column account_manager text,
  add column performance_channel text,
  add column removed_in_hubspot_at timestamptz,
  add column removed_reason text check (removed_reason in ('deleted', 'left_pipeline', 'company_deleted', 'merged')),
  add column removal_reported_at timestamptz;

create unique index channel_deals_hubspot_deal_uq on channel_deals (is_test, hubspot_deal_id) where hubspot_deal_id is not null;

-- Test mode's fake HubSpot portal. Changed on the Test HubSpot page; read by the app
-- through the same HubSpot calls it makes live (answered from here).
create table test_hubspot_objects (
  object_type text not null check (object_type in ('company', 'deal', 'owner')),
  id text not null,
  properties jsonb not null default '{}',
  company_id text,
  deleted_at timestamptz,
  merged_into text,
  updated_at timestamptz not null default now(),
  primary key (object_type, id)
);

create trigger test_hubspot_objects_updated_at before update on test_hubspot_objects
  for each row execute function set_updated_at();

-- Write what the HubSpot sync decided, all in one transaction: client rows, deal rows,
-- and one change-log line per difference (source hubspot). Rows are upserted by id.
create or replace function apply_hubspot_sync(p_clients jsonb, p_deals jsonb, p_changes jsonb, p_reason text)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- One sync at a time, so a webhook and the 15-minute check can't interleave.
  perform pg_advisory_xact_lock(hashtext('apply_hubspot_sync'));

  insert into clients (id, name, size_band, channels, is_test, account_manager, total_budget, currency, hubspot_company_id,
                       ppc_status, removed_in_hubspot_at, removed_reason, merged_into)
  select c.id, c.name, c.size_band, c.channels, c.is_test, c.account_manager, c.total_budget, coalesce(c.currency, 'AUD'),
         c.hubspot_company_id, c.ppc_status, c.removed_in_hubspot_at, c.removed_reason, c.merged_into
  from jsonb_to_recordset(p_clients) as c(
    id uuid, name text, size_band size_band, channels text[], is_test boolean, account_manager text, total_budget numeric,
    currency text, hubspot_company_id text, ppc_status ppc_status, removed_in_hubspot_at timestamptz, removed_reason text, merged_into uuid
  )
  on conflict (id) do update set
    name = excluded.name,
    channels = excluded.channels,
    account_manager = excluded.account_manager,
    total_budget = excluded.total_budget,
    hubspot_company_id = excluded.hubspot_company_id,
    ppc_status = excluded.ppc_status,
    removed_in_hubspot_at = excluded.removed_in_hubspot_at,
    removed_reason = excluded.removed_reason,
    merged_into = excluded.merged_into,
    -- Back in HubSpot: the next removal is listed again.
    removal_reported_at = case when excluded.removed_in_hubspot_at is null then null else clients.removal_reported_at end;

  insert into channel_deals (id, client_id, hubspot_deal_id, deal_name, channel, monthly_budget, ppc_status, is_test,
                             account_manager, performance_channel, removed_in_hubspot_at, removed_reason)
  select d.id, d.client_id, d.hubspot_deal_id, d.deal_name, d.channel, d.monthly_budget, d.ppc_status, d.is_test,
         d.account_manager, d.performance_channel, d.removed_in_hubspot_at, d.removed_reason
  from jsonb_to_recordset(p_deals) as d(
    id uuid, client_id uuid, hubspot_deal_id text, deal_name text, channel text, monthly_budget numeric, ppc_status ppc_status,
    is_test boolean, account_manager text, performance_channel text, removed_in_hubspot_at timestamptz, removed_reason text
  )
  on conflict (id) do update set
    client_id = excluded.client_id,
    deal_name = excluded.deal_name,
    channel = excluded.channel,
    monthly_budget = excluded.monthly_budget,
    ppc_status = excluded.ppc_status,
    account_manager = excluded.account_manager,
    performance_channel = excluded.performance_channel,
    removed_in_hubspot_at = excluded.removed_in_hubspot_at,
    removed_reason = excluded.removed_reason,
    removal_reported_at = case when excluded.removed_in_hubspot_at is null then null else channel_deals.removal_reported_at end;

  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  select 'hubspot', null, 'HubSpot', x.kind, x.action, x.subject, x.scope_label, x.client_id, x.before, x.after, p_reason
  from jsonb_to_recordset(p_changes) as x(kind text, action text, subject text, scope_label text, client_id uuid, before jsonb, after jsonb);

  return jsonb_array_length(p_changes);
end $$;

-- Mute a client's alerts until a date (app only), logged in the same transaction.
create or replace function set_client_mute(p_client_id uuid, p_until date, p_actor_id uuid, p_actor_name text, p_reason text)
returns change_log
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_before date;
  v_name text;
  v_row change_log;
begin
  select mute_until, name into v_before, v_name from clients where id = p_client_id for update;
  if v_name is null then raise exception 'No such client'; end if;
  update clients set mute_until = p_until where id = p_client_id;
  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  values ('app', p_actor_id, p_actor_name, 'client', case when p_until is null then 'removed' else 'changed' end,
          v_name, 'Mute alerts until', p_client_id, to_jsonb(v_before), to_jsonb(p_until), p_reason)
  returning * into v_row;
  return v_row;
end $$;

-- Load (or reset) the test seed: now with client PPC Status and each deal's AM and
-- Performance Channel. Same rules as before: every test client goes, then the seed
-- is written again with its fixed ids. Real clients are never touched.
drop function load_test_seed(jsonb, jsonb);

create or replace function load_test_seed(p_clients jsonb, p_deals jsonb)
returns table (clients integer, deals integer)
language plpgsql
security invoker
set search_path = public
as $$
begin
  update clients set merged_into = null where is_test;
  delete from clients where is_test;

  insert into clients (id, name, size_band, channels, is_test, account_manager, total_budget, currency, hubspot_company_id, ppc_status)
  select c.id, c.name, c.size_band, c.channels, true, c.account_manager, c.total_budget, c.currency, c.hubspot_company_id,
         coalesce(c.ppc_status, 'active')
  from jsonb_to_recordset(p_clients) as c(
    id uuid, name text, size_band size_band, channels text[], account_manager text,
    total_budget numeric, currency text, hubspot_company_id text, ppc_status ppc_status
  );

  insert into channel_deals (id, client_id, hubspot_deal_id, deal_name, channel, monthly_budget, ppc_status, is_test,
                             account_manager, performance_channel)
  select d.id, d.client_id, d.hubspot_deal_id, d.deal_name, d.channel, d.monthly_budget, d.ppc_status, true,
         d.account_manager, d.performance_channel
  from jsonb_to_recordset(p_deals) as d(
    id uuid, client_id uuid, hubspot_deal_id text, deal_name text, channel text,
    monthly_budget numeric, ppc_status ppc_status, account_manager text, performance_channel text
  );

  return query select
    (select count(*)::integer from clients where is_test),
    (select count(*)::integer from channel_deals where is_test);
end $$;

alter table test_hubspot_objects enable row level security;

revoke all on test_hubspot_objects from anon, authenticated;
revoke execute on function apply_hubspot_sync, set_client_mute, load_test_seed from public, anon, authenticated;
grant execute on function apply_hubspot_sync, set_client_mute, load_test_seed to service_role;
