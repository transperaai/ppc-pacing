-- Ticket #21: the AI wrapper and /pacing ask (maintenance kit A4, A5, A6, A12). Additive only:
-- three new tables, and the HTTP log may now record the app's own AI calls ('ai').

-- AI run records (A12): one row per /pacing ask. The question, every tool call with the
-- data it returned, the model's draft answer and what was actually sent. Kept 90 days,
-- read by Admins only (System health), never by the browser directly.
create table if not exists ai_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  user_id uuid references app_users (id),
  user_name text not null,
  question text not null,
  model text not null,
  -- answered, unverified (a figure didn't match), capped, stopped (a loop fail-safe), off, failed
  outcome text not null default 'running' check (outcome in ('running', 'answered', 'unverified', 'capped', 'stopped', 'off', 'failed')),
  steps integer not null default 0,
  cost numeric(12, 6) not null default 0,
  tool_calls jsonb not null default '[]'::jsonb,
  draft text,
  answer text,
  problems jsonb not null default '[]'::jsonb,
  is_test boolean not null default false
);
create index if not exists ai_runs_recent on ai_runs (is_test, started_at desc);
alter table ai_runs enable row level security;

-- Every AI call's cost, from OpenRouter's answer (A4). `day` is the Melbourne day the daily
-- cap counts against (A5).
create table if not exists ai_calls (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null,
  run_id bigint references ai_runs (id) on delete set null,
  model text not null,
  cost numeric(12, 6) not null default 0,
  prompt_tokens integer,
  completion_tokens integer,
  status integer,
  is_test boolean not null default false
);
create index if not exists ai_calls_day on ai_calls (is_test, day);
alter table ai_calls enable row level security;

-- The cap's Slack notices, once a day each: the 80% warning and the 100% stop.
create table if not exists ai_notices (
  day date not null,
  kind text not null check (kind in ('warning', 'stop')),
  is_test boolean not null default false,
  sent_at timestamptz not null default now(),
  primary key (day, kind, is_test)
);
alter table ai_notices enable row level security;

alter table outbound_calls drop constraint if exists outbound_calls_service_check;
alter table outbound_calls add constraint outbound_calls_service_check check (service in ('hubspot', 'windsor', 'slack', 'router', 'openrouter', 'claude', 'sentry', 'ai'));
