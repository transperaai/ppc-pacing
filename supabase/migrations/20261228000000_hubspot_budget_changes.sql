-- Ticket #14: HubSpot budget changes, apply or hold (F-07; AC-16). Additive only.
-- A big HubSpot change (or one that clashes with a scheduled app change) waits in
-- held_budget_changes (added by ticket #13) until someone confirms it or keeps the old
-- value. These columns record why it was held, who decided it and how, and the escalation:
-- the escalation contacts are tagged once it has waited 24 hours, then reminded every 3 days.
alter table held_budget_changes
  add column if not exists conflict_edit_id bigint references budget_edits (id) on delete set null,
  add column if not exists escalated_at timestamptz,
  add column if not exists reminders integer not null default 0,
  add column if not exists last_reminded_at timestamptz,
  add column if not exists resolved_by text,
  add column if not exists reason text;
