-- Ticket #18 (F-19, AC-08): the Monday winners scan reads every campaign, ad set / ad group
-- and ad's figures added up over 14 days. Added up here, one row per channel deal and entity,
-- with the names and statuses from its newest day, so the scan reads a few hundred rows rather
-- than every daily row. The same as addUpEntities in src/lib/winners.ts. Read only.

create or replace function winner_totals(p_is_test boolean, p_from date, p_to date)
returns table (
  deal_id uuid,
  client_id uuid,
  channel text,
  account_id text,
  level text,
  entity_id text,
  campaign_id text,
  campaign_name text,
  campaign_type text,
  campaign_status text,
  ad_group_id text,
  ad_group_name text,
  ad_group_status text,
  ad_name text,
  spend numeric,
  conversions numeric,
  value numeric,
  impressions bigint,
  clicks bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select distinct on (m.deal_id, m.account_id, m.level, m.entity_id)
    m.deal_id, m.client_id, m.channel, m.account_id, m.level, m.entity_id,
    m.campaign_id, m.campaign_name, m.campaign_type, m.campaign_status,
    m.ad_group_id, m.ad_group_name, m.ad_group_status, m.ad_name,
    round(sum(m.spend) over w, 2),
    round(sum(m.conversions) over w, 2),
    case when bool_or(m.conversion_value is null) over w then null else round(sum(m.conversion_value) over w, 2) end,
    (sum(m.impressions) over w)::bigint,
    (sum(m.clicks) over w)::bigint
  from ad_metrics_daily m
  where m.is_test = p_is_test and m.date between p_from and p_to
  window w as (partition by m.deal_id, m.account_id, m.level, m.entity_id)
  order by m.deal_id, m.account_id, m.level, m.entity_id, m.date desc;
$$;

revoke execute on function winner_totals from public, anon, authenticated;
grant execute on function winner_totals to service_role;
