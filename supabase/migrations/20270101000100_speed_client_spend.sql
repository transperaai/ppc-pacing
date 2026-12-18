-- Speed (17 Dec): a client page added up spend and KPI figures for every client, then kept only
-- its own. With 5 live clients that was about 430 KB a page view; with 67+ it would be several MB.
-- These three functions do the same sums for one client (or its channel deals) only.
-- Additive: three new functions and two new indexes. No data changes; the all-client
-- functions stay as they are for the board, alerts and schedules.

-- Spend per channel and day for one client, campaign rows only (metricStore.dailySpend with a client).
create or replace function client_daily_spend_totals(p_is_test boolean, p_from date, p_client_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('client_id', client_id, 'channel', channel, 'date', date, 'spend', spend) order by first_id), '[]'::jsonb)
  from (
    select client_id, channel, date, sum(spend) as spend, min(id) as first_id
    from ad_metrics_daily
    where is_test = p_is_test and client_id = p_client_id and level = 'campaign' and date >= p_from
    group by client_id, channel, date
  ) t
$$;

-- Spend per campaign and day for some channel deals (metricStore.campaignSpend with deals).
create or replace function deal_campaign_spend_totals(p_is_test boolean, p_from date, p_deal_ids uuid[])
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('deal_id', deal_id, 'campaign_id', campaign_id, 'campaign_name', campaign_name, 'date', date, 'spend', spend) order by first_id), '[]'::jsonb)
  from (
    select deal_id, campaign_id, (array_agg(campaign_name order by id))[1] as campaign_name, date, sum(spend) as spend, min(id) as first_id
    from ad_metrics_daily
    where is_test = p_is_test and deal_id = any(p_deal_ids) and level = 'campaign' and date >= p_from
    group by deal_id, campaign_id, date
  ) t
$$;

-- KPI figures per channel and day for one client (metricStore.kpiFigures with a client).
create or replace function client_kpi_daily_figures(p_is_test boolean, p_from date, p_client_id uuid)
returns table (client_id uuid, channel text, days jsonb)
language sql
stable
security invoker
set search_path = public
as $$
  with d as (
    select m.client_id, m.channel, m.date,
      round(sum(m.spend), 2) as spend,
      sum(m.impressions) as impressions,
      sum(m.clicks) as clicks,
      round(sum(m.conversions), 2) as conversions,
      round(sum(m.conversion_value), 2) as value,
      coalesce(sum(m.budget_lost_impression_share * m.impressions) filter (where m.budget_lost_impression_share is not null and m.impressions > 0), 0) as lost_weighted,
      coalesce(sum(m.impressions) filter (where m.budget_lost_impression_share is not null and m.impressions > 0), 0) as lost_impressions,
      coalesce(sum(m.frequency * m.impressions) filter (where m.frequency is not null and m.frequency > 0 and m.impressions > 0), 0) as freq_weighted,
      coalesce(sum(m.impressions) filter (where m.frequency is not null and m.frequency > 0 and m.impressions > 0), 0) as freq_impressions
    from ad_metrics_daily m
    where m.is_test = p_is_test and m.client_id = p_client_id and m.level = 'campaign' and m.date >= p_from
    group by m.client_id, m.channel, m.date
  )
  select d.client_id, d.channel,
    jsonb_agg(jsonb_build_object(
      'date', d.date, 'spend', d.spend, 'impressions', d.impressions, 'clicks', d.clicks, 'conversions', d.conversions, 'value', d.value,
      'lostWeighted', d.lost_weighted, 'lostImpressions', d.lost_impressions, 'freqWeighted', d.freq_weighted, 'freqImpressions', d.freq_impressions
    ) order by d.date)
  from d
  group by d.client_id, d.channel;
$$;

revoke execute on function client_daily_spend_totals from public, anon, authenticated;
grant execute on function client_daily_spend_totals to service_role;
revoke execute on function deal_campaign_spend_totals from public, anon, authenticated;
grant execute on function deal_campaign_spend_totals to service_role;
revoke execute on function client_kpi_daily_figures from public, anon, authenticated;
grant execute on function client_kpi_daily_figures to service_role;

-- One client's (or channel deal's) campaign rows from a day on.
create index if not exists ad_metrics_daily_client_spend_idx on ad_metrics_daily (is_test, client_id, level, date);
create index if not exists ad_metrics_daily_deal_spend_idx on ad_metrics_daily (is_test, deal_id, level, date);
