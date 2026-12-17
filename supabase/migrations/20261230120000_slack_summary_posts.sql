-- Ticket #12: the 9:00 summary is posted once per day. Each post claims its date key here
-- first, so a re-run (the 15-minute job, a retry, a second press of "Send" in test mode)
-- never posts twice. Additive: a new table only.
create table if not exists slack_posts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('summary')),
  day date not null,
  is_test boolean not null default false,
  channel text,
  ts text,
  claimed_at timestamptz not null default now(),
  posted_at timestamptz,
  unique (kind, day, is_test)
);
alter table slack_posts enable row level security;
revoke all on slack_posts from anon, authenticated;
