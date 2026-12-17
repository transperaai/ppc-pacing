-- Client page (17 Dec): the Campaigns tab now loads with every client page, so its winners
-- read only that client's figures instead of every client's, and stay quick with 67+ clients.
-- Same sums as winner_totals, for one client. Additive: one new function, no data changes.
create or replace function client_winner_totals(p_is_test boolean, p_from date, p_to date, p_client_id uuid)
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
  where m.is_test = p_is_test and m.client_id = p_client_id and m.date between p_from and p_to
  window w as (partition by m.deal_id, m.account_id, m.level, m.entity_id)
  order by m.deal_id, m.account_id, m.level, m.entity_id, m.date desc;
$$;
revoke execute on function client_winner_totals from public, anon, authenticated;
grant execute on function client_winner_totals to service_role;
