-- Ticket #16 (Austin, 17 Dec 2026): a flight is tied to the campaigns that run it, so its spend
-- is exact (those campaigns' spend on its dates). Additive: a column and a save_extra overload
-- that takes the campaigns; the old save_extra stays for anything still calling it.

alter table extras add column if not exists campaigns jsonb not null default '[]'::jsonb;

create or replace function save_extra(
  p_id uuid, p_deal_id uuid, p_name text, p_amount numeric, p_start date, p_end date, p_reason text,
  p_client_approved boolean, p_remove boolean, p_actor_id uuid, p_actor_name text, p_subject text,
  p_campaigns jsonb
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
  v_row change_log;
begin
  select d.client_id into v_client from channel_deals d where d.id = p_deal_id;
  if v_client is null then raise exception 'No such channel deal'; end if;
  if not p_remove and (p_campaigns is null or jsonb_typeof(p_campaigns) <> 'array' or jsonb_array_length(p_campaigns) = 0) then
    raise exception 'Pick at least one campaign that runs this flight';
  end if;

  if p_id is not null then
    select * into v_old from extras where id = p_id and deal_id = p_deal_id and removed_at is null for update;
    if v_old.id is null then raise exception 'No such Extra'; end if;
    if v_old.ended_at is not null then raise exception 'This Extra has ended, so it can''t be changed'; end if;
  end if;

  if p_remove then
    update extras set removed_at = now(), updated_at = now() where id = p_id returning * into v_new;
  elsif p_id is null then
    insert into extras (deal_id, name, amount, start_date, end_date, reason, client_approved, created_by, is_test, campaigns)
    select p_deal_id, p_name, p_amount, p_start, p_end, p_reason, p_client_approved, p_actor_id, d.is_test, p_campaigns
    from channel_deals d where d.id = p_deal_id
    returning * into v_new;
  else
    update extras set name = p_name, amount = p_amount, start_date = p_start, end_date = p_end, reason = p_reason,
      client_approved = v_old.client_approved or p_client_approved, campaigns = p_campaigns, updated_at = now()
    where id = p_id returning * into v_new;
  end if;

  insert into change_log (source, actor_id, actor_name, kind, action, subject, scope_label, client_id, before, after, reason)
  values ('app', p_actor_id, p_actor_name, 'extra', case when p_remove then 'removed' else 'changed' end,
          p_subject, 'Extra', v_client,
          case when v_old.id is null then null else jsonb_build_object('name', v_old.name, 'amount', v_old.amount, 'start', v_old.start_date, 'end', v_old.end_date, 'campaigns', v_old.campaigns) end,
          case when p_remove then null else jsonb_build_object('name', v_new.name, 'amount', v_new.amount, 'start', v_new.start_date, 'end', v_new.end_date, 'clientApproved', v_new.client_approved, 'campaigns', v_new.campaigns) end,
          p_reason)
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function save_extra(uuid, uuid, text, numeric, date, date, text, boolean, boolean, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function save_extra(uuid, uuid, text, numeric, date, date, text, boolean, boolean, uuid, text, text, jsonb) to service_role;
