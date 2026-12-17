-- Ticket #13: edit a budget in the app, with HubSpot write-back (F-06, F-09, F-10; AC-15).
-- Additive only. Like the earlier tables, RLS is on with no policies: only the server
-- (service role, after its own role check) reads or writes them. Test rows go with
-- their test clients and deals when the seed is reset (cascade).

-- One row per Edit budget save. Scheduled (future-dated) saves wait here until their
-- date; a save HubSpot refused waits here for Retry. `channels` holds each changed
-- channel deal's before and after; `lines` the One channel dated lines that were saved.
create table budget_edits (
  id bigint generated always as identity primary key,
  client_id uuid not null references clients (id) on delete cascade,
  mode text not null check (mode in ('client', 'channel')),
  deal_id uuid references channel_deals (id) on delete cascade,
  effective_from date not null,
  status text not null check (status in ('scheduled', 'written', 'not_written', 'failed', 'cancelled')),
  -- What the row was before it was resolved: a failed save that was retried, or a scheduled one that applied.
  resolved_from text check (resolved_from in ('failed', 'scheduled')),
  reason text not null check (length(trim(reason)) > 0),
  client_approved boolean not null default false,
  big boolean not null default false,
  total_before numeric(12, 2),
  total_after numeric(12, 2),
  channels jsonb not null default '[]',
  lines jsonb,
  hubspot_result text not null,
  error text,
  actor_id uuid references app_users (id),
  actor_name text not null,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index budget_edits_client_idx on budget_edits (client_id, created_at desc);
create index budget_edits_status_idx on budget_edits (status, effective_from);

-- A channel's dated budget lines for one month (F-10). When a deal has lines for a month
-- they replace the single month line in pacing. A line that runs across the day it was
-- saved keeps `locked_amount` as the plan up to `locked_through` (days before today keep
-- their plan); the rest of the line is spread over its remaining days.
create table budget_lines (
  id bigint generated always as identity primary key,
  deal_id uuid not null references channel_deals (id) on delete cascade,
  month date not null,
  start_date date not null,
  end_date date not null,
  amount numeric(12, 2) not null check (amount >= 0),
  locked_amount numeric(12, 2) not null default 0,
  locked_through date,
  name text,
  reason text,
  edit_id bigint references budget_edits (id) on delete set null,
  saved_at timestamptz not null default now(),
  is_test boolean not null default false,
  check (end_date >= start_date)
);

create index budget_lines_deal_idx on budget_lines (deal_id, month, start_date);

-- The app's own HubSpot budget values, so the HubSpot sync can tell them from a change
-- someone made in HubSpot (no echo loop):
-- - writing: the app is writing this value now; a webhook or check that sees it is the echo.
-- - local: write-back is off, so the app holds this value and HubSpot still has `hubspot_value`;
--   while HubSpot still says that, the app keeps its own value.
create table hubspot_budget_marks (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('writing', 'local')),
  object_type text not null check (object_type in ('company', 'deal')),
  object_id text not null,
  app_value numeric(12, 2),
  hubspot_value numeric(12, 2),
  client_id uuid references clients (id) on delete cascade,
  deal_id uuid references channel_deals (id) on delete cascade,
  edit_id bigint references budget_edits (id) on delete cascade,
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);

create index hubspot_budget_marks_object_idx on hubspot_budget_marks (is_test, object_type, object_id);

-- A big budget change made in HubSpot, held until someone confirms it or keeps the old
-- value (F-07). Ticket #14 fills this from the HubSpot sync and adds Confirm and Keep;
-- ticket #13 reads it so a channel with a change waiting can't be edited in the app.
create table held_budget_changes (
  id bigint generated always as identity primary key,
  client_id uuid not null references clients (id) on delete cascade,
  deal_id uuid references channel_deals (id) on delete cascade,
  field text not null check (field in ('channel', 'total')),
  old_value numeric(12, 2),
  new_value numeric(12, 2),
  status text not null default 'waiting' check (status in ('waiting', 'confirmed', 'kept')),
  changed_by text,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index held_budget_changes_waiting_idx on held_budget_changes (is_test, status);

-- The HubSpot result of a budget save, shown on Change log ("HubSpot: written").
alter table change_log add column hubspot_result text;

-- Apply a budget save to the app, all in one transaction:
-- 1. Stale-form check: every expected value must still be what the form opened with,
--    or nothing is changed (raises STALE: <json of what it is now>).
-- 2. When p_apply: the channel deals' and client's budgets, the budget_changes rows,
--    and the channel's dated lines for the month (replaced).
-- 3. The budget_edits row (new, or the scheduled / failed one being resolved).
-- 4. One change-log line per changed value, with the HubSpot result.
create or replace function save_budget_edit(p jsonb)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client clients;
  v_now numeric;
  v_stale jsonb := '[]';
  v_edit bigint := nullif(p->>'edit_id', '')::bigint;
  x jsonb;
begin
  select * into v_client from clients where id = (p->>'client_id')::uuid for update;
  if v_client.id is null then raise exception 'No such client'; end if;

  if p ? 'expect_total' and v_client.total_budget is distinct from (p->>'expect_total')::numeric then
    v_stale := v_stale || jsonb_build_object('field', 'total', 'now', v_client.total_budget);
  end if;
  for x in select * from jsonb_array_elements(coalesce(p->'expect_deals', '[]')) loop
    select monthly_budget into v_now from channel_deals where id = (x->>'deal_id')::uuid for update;
    if v_now is distinct from (x->>'budget')::numeric then
      v_stale := v_stale || jsonb_build_object('field', 'channel', 'deal_id', x->>'deal_id', 'now', v_now);
    end if;
  end loop;
  if jsonb_array_length(v_stale) > 0 then raise exception 'STALE:%', v_stale::text; end if;

  if coalesce((p->>'apply')::boolean, false) then
    if p ? 'total_after' then
      update clients set total_budget = (p->>'total_after')::numeric where id = v_client.id;
    end if;
    for x in select * from jsonb_array_elements(coalesce(p->'channels', '[]')) loop
      update channel_deals set monthly_budget = (x->>'after')::numeric where id = (x->>'deal_id')::uuid and client_id = v_client.id;
    end loop;
    insert into budget_changes (deal_id, effective_from, monthly_budget, previous_budget, source, is_test)
    select (c->>'deal_id')::uuid, (c->>'effective_from')::date, (c->>'monthly_budget')::numeric, (c->>'previous_budget')::numeric, 'app', v_client.is_test
    from jsonb_array_elements(coalesce(p->'budget_changes', '[]')) c;
    -- Dated lines: each listed deal's lines for the month are replaced (an empty list removes them).
    for x in select * from jsonb_array_elements(coalesce(p->'line_sets', '[]')) loop
      delete from budget_lines where deal_id = (x->>'deal_id')::uuid and month = (x->>'month')::date;
      insert into budget_lines (deal_id, month, start_date, end_date, amount, locked_amount, locked_through, name, reason, edit_id, is_test)
      select (x->>'deal_id')::uuid, (x->>'month')::date, (l->>'start')::date, (l->>'end')::date, (l->>'amount')::numeric,
             coalesce((l->>'locked_amount')::numeric, 0), nullif(l->>'locked_through', '')::date, l->>'name', p->>'reason', null, v_client.is_test
      from jsonb_array_elements(x->'lines') l;
    end loop;
  end if;

  if v_edit is null then
    insert into budget_edits (client_id, mode, deal_id, effective_from, status, reason, client_approved, big, total_before, total_after,
                              channels, lines, hubspot_result, error, actor_id, actor_name, is_test)
    values (v_client.id, p->>'mode', nullif(p->>'deal_id', '')::uuid, (p->>'effective_from')::date, p->>'status', p->>'reason',
            coalesce((p->>'client_approved')::boolean, false), coalesce((p->>'big')::boolean, false),
            (p->>'total_before')::numeric, (p->>'total_after')::numeric, coalesce(p->'channels', '[]'), p->'lines',
            p->>'hubspot_result', p->>'error', nullif(p->>'actor_id', '')::uuid, p->>'actor_name', v_client.is_test)
    returning id into v_edit;
  else
    update budget_edits set
      status = p->>'status',
      resolved_from = case when p->>'status' in ('written', 'not_written', 'cancelled') and status in ('failed', 'scheduled') then status else resolved_from end,
      resolved_at = case when p->>'status' in ('written', 'not_written', 'cancelled') then now() else resolved_at end,
      hubspot_result = p->>'hubspot_result',
      error = p->>'error'
    where id = v_edit and client_id = v_client.id;
  end if;
  update budget_lines set edit_id = v_edit where edit_id is null and saved_at = now() and is_test = v_client.is_test;

  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason, hubspot_result)
  select case when coalesce((p->>'system')::boolean, false) then 'system'::change_source else 'app'::change_source end,
         nullif(p->>'actor_id', '')::uuid, p->>'actor_name', 'budget', 'changed', l->>'subject', l->>'scope_label', v_client.id,
         l->'before', l->'after', p->>'reason', p->>'hubspot_result'
  from jsonb_array_elements(coalesce(p->'log', '[]')) l;

  return v_edit;
end $$;

alter table budget_edits enable row level security;
alter table budget_lines enable row level security;
alter table hubspot_budget_marks enable row level security;
alter table held_budget_changes enable row level security;

revoke all on budget_edits, budget_lines, hubspot_budget_marks, held_budget_changes from anon, authenticated;
revoke execute on function save_budget_edit from public, anon, authenticated;
grant execute on function save_budget_edit to service_role;
