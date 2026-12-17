-- Speed (17 Dec): the board, client page and Edit budget added up spend in the app from every
-- campaign row since the start of last month, read 1,000 rows a request one after another
-- (about 7 requests in live data). These two functions add them up in the database and send
-- the totals back in one answer. Same totals, same order (first row by id), same world (is_test).
-- Additive: two new functions and two new indexes. No data changes.

-- Spend per client, channel and day, campaign rows only (metricStore.dailySpend).
create or replace function daily_spend_totals(p_is_test boolean, p_from date)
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
    where is_test = p_is_test and level = 'campaign' and date >= p_from
    group by client_id, channel, date
  ) t
$$;

-- Spend per channel deal, campaign and day, with the campaign's name (metricStore.campaignSpend).
create or replace function campaign_spend_totals(p_is_test boolean, p_from date)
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
    where is_test = p_is_test and level = 'campaign' and date >= p_from
    group by deal_id, campaign_id, date
  ) t
$$;

revoke execute on function daily_spend_totals from public, anon, authenticated;
grant execute on function daily_spend_totals to service_role;
revoke execute on function campaign_spend_totals from public, anon, authenticated;
grant execute on function campaign_spend_totals to service_role;

-- The spend reads above filter on world, level and date.
create index if not exists ad_metrics_daily_spend_idx on ad_metrics_daily (is_test, level, date);
-- System health's call log reads the newest calls for one world (and one service).
create index if not exists outbound_calls_world_idx on outbound_calls (test_mode, id desc);
create index if not exists outbound_calls_service_world_idx on outbound_calls (service, test_mode, id desc);
