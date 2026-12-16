-- Ticket #8: link Windsor accounts to channel deals (F-01, F-02, F-03; AC-04).
-- Like the earlier tables, RLS is on with no policies: only the server (service role,
-- after its own role check) reads or writes them. Links live in the app only and are
-- never written to HubSpot. Every link, unlink and ignore writes a change-log line
-- (kind "link") in the same transaction.

-- Windsor's account list (ds-accounts) as the app last read it, per world.
create table windsor_accounts (
  is_test boolean not null default false,
  connector text not null,
  account_id text not null,
  account_name text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Ignored: not a client's account (an internal test, say). Hidden from Unmapped; reversible.
  ignored_at timestamptz,
  ignored_by uuid references app_users (id),
  ignore_reason text,
  primary key (is_test, connector, account_id)
);

-- Test mode only: accounts "connected in Windsor" on System health, so the fake
-- Windsor lists them (ticket #8 scenario 5). Emptied when the seed is reset.
create table test_windsor_accounts (
  connector text not null,
  account_id text not null,
  account_name text not null,
  connected_at timestamptz not null default now(),
  primary key (connector, account_id)
);

-- Record what Windsor listed: new accounts are first seen now; known ones get last seen and their current name.
create or replace function windsor_accounts_seen(p_is_test boolean, p_accounts jsonb, p_at timestamptz)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_before integer;
  v_after integer;
begin
  select count(*) into v_before from windsor_accounts where is_test = p_is_test;
  insert into windsor_accounts (is_test, connector, account_id, account_name, first_seen_at, last_seen_at)
  select p_is_test, a.connector, a.account_id, a.account_name, p_at, p_at
  from jsonb_to_recordset(p_accounts) as a(connector text, account_id text, account_name text)
  on conflict (is_test, connector, account_id) do update set
    account_name = excluded.account_name,
    last_seen_at = excluded.last_seen_at;
  select count(*) into v_after from windsor_accounts where is_test = p_is_test;
  return v_after - v_before;
end $$;

-- A person confirmed a link: the link, clearing any Ignore, and the log line together.
create or replace function confirm_account_link(
  p_is_test boolean, p_deal_id uuid, p_connector text, p_account_id text, p_account_name text,
  p_actor_id uuid, p_actor_name text, p_log jsonb
) returns table (link_id uuid, log_id bigint)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_link uuid;
  v_log bigint;
begin
  if exists (select 1 from linked_accounts where is_test = p_is_test and connector = p_connector and account_id = p_account_id) then
    raise exception 'Already linked';
  end if;
  insert into linked_accounts (deal_id, connector, account_id, account_name, is_test, linked_by)
  values (p_deal_id, p_connector, p_account_id, p_account_name, p_is_test, p_actor_id)
  returning id into v_link;
  update windsor_accounts set ignored_at = null, ignored_by = null, ignore_reason = null
  where is_test = p_is_test and connector = p_connector and account_id = p_account_id;
  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  values ('app', p_actor_id, p_actor_name, 'link', 'changed', p_log->>'subject', p_log->>'scope_label',
          (p_log->>'client_id')::uuid, p_log->'before', p_log->'after', p_log->>'reason')
  returning id into v_log;
  return query select v_link, v_log;
end $$;

-- Remove a link and log it. Figures already loaded stay with the deal (history kept).
create or replace function unlink_account(p_is_test boolean, p_connector text, p_account_id text, p_actor_id uuid, p_actor_name text, p_log jsonb)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_log bigint;
begin
  delete from linked_accounts where is_test = p_is_test and connector = p_connector and account_id = p_account_id;
  if not found then raise exception 'Not linked'; end if;
  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  values ('app', p_actor_id, p_actor_name, 'link', 'removed', p_log->>'subject', p_log->>'scope_label',
          (p_log->>'client_id')::uuid, p_log->'before', p_log->'after', p_log->>'reason')
  returning id into v_log;
  return v_log;
end $$;

-- Ignore an account (or stop ignoring it) and log it.
create or replace function set_account_ignored(p_is_test boolean, p_connector text, p_account_id text, p_ignored boolean, p_actor_id uuid, p_actor_name text, p_log jsonb)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_log bigint;
begin
  update windsor_accounts
  set ignored_at = case when p_ignored then now() end,
      ignored_by = case when p_ignored then p_actor_id end,
      ignore_reason = case when p_ignored then p_log->>'reason' end
  where is_test = p_is_test and connector = p_connector and account_id = p_account_id;
  if not found then raise exception 'No such account'; end if;
  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  values ('app', p_actor_id, p_actor_name, 'link', case when p_ignored then 'changed' else 'removed' end, p_log->>'subject', p_log->>'scope_label',
          null, p_log->'before', p_log->'after', p_log->>'reason')
  returning id into v_log;
  return v_log;
end $$;

alter table windsor_accounts enable row level security;
alter table test_windsor_accounts enable row level security;
revoke all on windsor_accounts, test_windsor_accounts from anon, authenticated;
revoke execute on function windsor_accounts_seen, confirm_account_link, unlink_account, set_account_ignored from public, anon, authenticated;
grant execute on function windsor_accounts_seen, confirm_account_link, unlink_account, set_account_ignored to service_role;
