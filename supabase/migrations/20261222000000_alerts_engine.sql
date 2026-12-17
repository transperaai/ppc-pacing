-- Ticket #10: the alerts engine and Alerts log (F-15, F-04; AC-06, AC-18).
-- Additive: the alerts table from ticket #5 gets the columns the engine and the log need,
-- and a new raise_alert() sits beside ticket #5's open_alert() (left as it is, so older
-- builds keep working against the same database).
--
-- - One alert per issue: the dedupe key is client + channel + type, or, for an unmapped
--   Windsor account (no client yet), the account + type.
-- - route: where the alert goes (A3 routing): immediate, the 9:00 summary, or the AM's thread.
-- - severity: how loud it is in the log (critical, high, warn, info).
-- - Mark known keeps the alert open with a note and stops its morning repeats.
-- - Closed by a person (Resolve) records who; closed on a load records the reason only.

alter table alerts alter column client_id drop not null;
alter table alerts add column if not exists account_id text;
alter table alerts add column if not exists route text not null default 'immediate';
alter table alerts add column if not exists severity text not null default 'high';
alter table alerts add column if not exists last_seen_at timestamptz;
alter table alerts add column if not exists times_seen integer not null default 1;
alter table alerts add column if not exists known_at timestamptz;
alter table alerts add column if not exists known_by text;
alter table alerts add column if not exists known_note text;
alter table alerts add column if not exists closed_by text;

alter table alerts drop constraint if exists alerts_route_check;
alter table alerts add constraint alerts_route_check check (route in ('immediate', 'summary', 'thread'));
alter table alerts drop constraint if exists alerts_severity_check;
alter table alerts add constraint alerts_severity_check check (severity in ('critical', 'high', 'warn', 'info'));
alter table alerts drop constraint if exists alerts_subject_check;
alter table alerts add constraint alerts_subject_check check (client_id is not null or account_id is not null);
alter table alerts drop constraint if exists alerts_known_note_check;
alter table alerts add constraint alerts_known_note_check check (status <> 'known' or length(trim(coalesce(known_note, ''))) > 0);

-- One open (or known) alert per issue, per world.
drop index if exists alerts_one_open_idx;
create unique index alerts_one_open_idx on alerts (coalesce(client_id::text, ''), coalesce(channel, ''), type, coalesce(account_id, ''), is_test) where status <> 'closed';
create index if not exists alerts_status_idx on alerts (is_test, status);

-- Raise an alert unless one is already open (or known) for the same issue. An existing
-- one gets the latest figures and is counted as seen again; the caller posts to Slack
-- only when it is new.
create or replace function raise_alert(
  p_type text,
  p_prefix text,
  p_client_id uuid,
  p_channel text,
  p_account_id text,
  p_account_manager text,
  p_title text,
  p_detail text,
  p_route text,
  p_severity text,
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
  where coalesce(a.client_id::text, '') = coalesce(p_client_id::text, '')
    and coalesce(a.channel, '') = coalesce(p_channel, '')
    and coalesce(a.account_id, '') = coalesce(p_account_id, '')
    and a.type = p_type and a.is_test = p_is_test and a.status <> 'closed'
  for update;
  if v_id is not null then
    update alerts
      set detail = p_detail, title = p_title, account_manager = p_account_manager, route = p_route, severity = p_severity,
          run_id = p_run_id, last_seen_at = now(), times_seen = times_seen + 1
      where id = v_id;
    return query select v_id, v_ref, false;
    return;
  end if;
  insert into alerts (ref, type, client_id, channel, account_id, account_manager, title, detail, route, severity, run_id, is_test, last_seen_at)
  values (p_prefix || '-' || nextval('alert_ref_seq'), p_type, p_client_id, p_channel, p_account_id, p_account_manager, p_title, p_detail, p_route, p_severity, p_run_id, p_is_test, now())
  returning id, ref into v_id, v_ref;
  return query select v_id, v_ref, true;
end $$;

revoke execute on function raise_alert from public, anon, authenticated;
grant execute on function raise_alert to service_role;
