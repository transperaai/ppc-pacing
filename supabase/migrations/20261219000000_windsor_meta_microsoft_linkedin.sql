-- Ticket #6: Meta, Microsoft and LinkedIn in the Windsor daily load (F-14, AC-02, AC-03).
-- Adds columns to ad_metrics_daily only (ticket #5's table). Nothing here touches
-- clients or channel_deals, which ticket #4 owns.

alter table ad_metrics_daily
  -- The ad group's or ad set's own status (Meta ad set, Microsoft ad group, LinkedIn ad set).
  add column ad_group_status text,
  -- A lifetime budget, in dollars (Meta campaign or ad set; LinkedIn Campaign or ad set).
  add column lifetime_budget numeric(14, 2),
  -- Microsoft: campaigns with the same shared budget id draw on one daily budget.
  add column shared_budget_id text,
  -- Average times each person saw the ads that day (Meta, LinkedIn).
  add column frequency numeric(10, 4),
  -- LinkedIn reports no conversion value through Windsor, so it can be empty.
  alter column conversion_value drop not null;

comment on column ad_metrics_daily.daily_budget is
  'The budget per day of the row''s own level: the campaign''s on campaign rows, the ad set''s on Meta and LinkedIn ad set rows. Meta''s cents are converted to dollars.';
