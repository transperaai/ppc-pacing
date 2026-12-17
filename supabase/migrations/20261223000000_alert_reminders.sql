-- Ticket #10, after Austin's QA of PR 44 (17 Dec 2026): Mark known no longer silences an
-- alert for good. It now asks when to remind again (1, 3 or 7 days). On the first morning
-- load on or after that day, if the alert is still there, it goes back to Open and the AM
-- is reminded in Slack; from the 2nd reminder the escalation contacts (Team) are tagged too.
-- Additive: new columns only.
--
-- - remind_on: the agency day (Melbourne) a Known alert comes back. Set by Mark known.
-- - reminders: how many times it has come back after being marked known.
-- - last_reminded_at: when it last came back.
-- - escalated_at: when the escalation contacts were first tagged.

alter table alerts add column if not exists remind_on date;
alter table alerts add column if not exists reminders integer not null default 0;
alter table alerts add column if not exists last_reminded_at timestamptz;
alter table alerts add column if not exists escalated_at timestamptz;
