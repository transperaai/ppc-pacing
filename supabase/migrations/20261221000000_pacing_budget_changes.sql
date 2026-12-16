-- Ticket #9: the pacing engine (F-14, F-06 mid-month rule; AC-05).
-- Like the earlier tables, RLS is on with no policies: only the server (service role,
-- after its own role check) reads or writes them.

-- Each change to a channel deal's monthly budget, from the day it takes effect. Pacing
-- keeps what was spent before that day and spreads the rest of the new budget over the
-- days left. Written by the HubSpot sync now; the app's own budget edits (ticket #13) add
-- theirs here too. Test deals' rows go with them when the seed is reset (cascade).
create table budget_changes (
  id bigint generated always as identity primary key,
  deal_id uuid not null references channel_deals (id) on delete cascade,
  effective_from date not null,
  monthly_budget numeric(12, 2),
  previous_budget numeric(12, 2),
  source text not null check (source in ('hubspot', 'app')),
  is_test boolean not null default false,
  recorded_at timestamptz not null default now()
);

create index budget_changes_deal_idx on budget_changes (deal_id, effective_from);

alter table budget_changes enable row level security;
