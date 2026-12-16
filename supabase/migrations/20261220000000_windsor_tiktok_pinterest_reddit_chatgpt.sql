-- Ticket #7: TikTok, Pinterest, Reddit and ChatGPT ads in the Windsor daily load (F-14, AC-02).
-- Adds columns to ad_metrics_daily only (ticket #5's table).

alter table ad_metrics_daily
  -- A lifetime budget's flight, first and last day, so its per-day equivalent can be shown
  -- (TikTok ad group schedule, Pinterest and ChatGPT ads campaign start and end).
  add column budget_start date,
  add column budget_end date;

comment on column ad_metrics_daily.lifetime_budget is
  'A lifetime budget, in dollars (Meta, LinkedIn, TikTok, Pinterest, Reddit; ChatGPT ads lifetime spend limit). Its per-day equivalent is lifetime_budget / days from budget_start to budget_end.';
comment on column ad_metrics_daily.currency is
  'The account currency Windsor reports. Empty for ChatGPT ads, whose connector sends none.';
