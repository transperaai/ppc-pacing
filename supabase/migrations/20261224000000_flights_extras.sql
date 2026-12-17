-- Ticket #16: Flights, Extras and month rollover (F-11, F-12; AC-05 flights, AC-06 budget missing).
-- Additive only. Like the earlier tables, RLS is on with no policies: only the server
-- (service role, after its own role check) reads or writes them.

-- Extras: money on top of a channel deal's normal monthly budget for set dates. They live
-- in the app only; HubSpot keeps the normal budget. Removing one keeps the row (removed_at)
-- so the history stays readable. Once the figures reach its last day it has ended: what it
-- spent (combined) and what was left are stored, and the "ended" line is written once.
-- Test deals' Extras go with them when the seed is reset (cascade).
create table extras (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references channel_deals (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  amount numeric(12, 2) not null check (amount > 0),
  start_date date not null,
  end_date date not null,
  reason text not null check (length(trim(reason)) > 0),
  client_approved boolean not null default false,
  created_by uuid references app_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  ended_at timestamptz,
  ended_spent numeric(12, 2),
  ended_unspent numeric(12, 2),
  -- When the ended line was listed in a 9:00 summary (ticket #12 sets it).
  ended_reported_at timestamptz,
  is_test boolean not null default false,
  check (end_date >= start_date),
  -- An Extra sits inside one calendar month: rollover ends it with the month.
  check (date_trunc('month', start_date) = date_trunc('month', end_date))
);

create index extras_deal_idx on extras (deal_id, start_date);

alter table extras enable row level security;

-- Add, change or remove an Extra and write its change-log line, in one transaction.
-- p_id null adds; p_remove removes. Ended Extras can't be changed.
create or replace function save_extra(
  p_id uuid, p_deal_id uuid, p_name text, p_amount numeric, p_start date, p_end date, p_reason text,
  p_client_approved boolean, p_remove boolean, p_actor_id uuid, p_actor_name text, p_subject text
)
returns change_log
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old extras;
  v_new extras;
  v_client uuid;
  v_client_name text;
  v_channel text;
  v_row change_log;
begin
  select d.client_id, c.name, d.channel into v_client, v_client_name, v_channel
  from channel_deals d join clients c on c.id = d.client_id where d.id = p_deal_id;
  if v_client is null then raise exception 'No such channel deal'; end if;

  if p_id is not null then
    select * into v_old from extras where id = p_id and deal_id = p_deal_id and removed_at is null for update;
    if v_old.id is null then raise exception 'No such Extra'; end if;
    if v_old.ended_at is not null then raise exception 'This Extra has ended, so it can''t be changed'; end if;
  end if;

  if p_remove then
    update extras set removed_at = now(), updated_at = now() where id = p_id returning * into v_new;
  elsif p_id is null then
    insert into extras (deal_id, name, amount, start_date, end_date, reason, client_approved, created_by, is_test)
    select p_deal_id, p_name, p_amount, p_start, p_end, p_reason, p_client_approved, p_actor_id, d.is_test
    from channel_deals d where d.id = p_deal_id
    returning * into v_new;
  else
    update extras set name = p_name, amount = p_amount, start_date = p_start, end_date = p_end, reason = p_reason,
      client_approved = v_old.client_approved or p_client_approved, updated_at = now()
    where id = p_id returning * into v_new;
  end if;

  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  values ('app', p_actor_id, p_actor_name, 'extra', case when p_remove then 'removed' else 'changed' end,
          p_subject, 'Extra', v_client,
          case when v_old.id is null then null else jsonb_build_object('name', v_old.name, 'amount', v_old.amount, 'start', v_old.start_date, 'end', v_old.end_date) end,
          case when p_remove then null else jsonb_build_object('name', v_new.name, 'amount', v_new.amount, 'start', v_new.start_date, 'end', v_new.end_date, 'clientApproved', v_new.client_approved) end,
          p_reason)
  returning * into v_row;
  return v_row;
end $$;

-- An Extra's dates have passed: store what it spent and write the "ended" line once (system).
create or replace function end_extra(p_id uuid, p_spent numeric, p_unspent numeric, p_line text, p_subject text)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_x extras;
  v_client uuid;
  v_client_name text;
  v_channel text;
begin
  select * into v_x from extras where id = p_id and removed_at is null and ended_at is null for update;
  if v_x.id is null then return false; end if;
  select d.client_id, c.name, d.channel into v_client, v_client_name, v_channel
  from channel_deals d join clients c on c.id = d.client_id where d.id = v_x.deal_id;
  update extras set ended_at = now(), ended_spent = p_spent, ended_unspent = p_unspent where id = p_id;
  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  values ('system', null, 'System', 'extra', 'changed', p_subject, 'Extra', v_client,
          jsonb_build_object('name', v_x.name, 'amount', v_x.amount, 'start', v_x.start_date, 'end', v_x.end_date),
          jsonb_build_object('ended', true, 'spent', p_spent, 'unspent', p_unspent),
          p_line);
  return true;
end $$;

-- Test mode's clock: the day test mode treats as today. Null (the default) is the seed's
-- "today", 15 Dec 2026. Only System health's time travel sets it; a seed reset clears it.
create table test_clock (
  id smallint primary key default 1 check (id = 1),
  today date,
  set_at timestamptz not null default now()
);
insert into test_clock (id, today) values (1, null);
alter table test_clock enable row level security;

revoke all on extras, test_clock from anon, authenticated;
revoke execute on function save_extra, end_extra from public, anon, authenticated;
grant execute on function save_extra, end_extra to service_role;
