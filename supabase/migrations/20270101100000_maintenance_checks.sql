-- Ticket #24: the daily maintenance checks call two more services through the HTTP layer:
-- the Claude maintenance task's /fire endpoint and Sentry's issues API (read only).
-- Widens the service check only; no rows change.
alter table outbound_calls drop constraint if exists outbound_calls_service_check;
alter table outbound_calls add constraint outbound_calls_service_check check (service in ('hubspot', 'windsor', 'slack', 'router', 'openrouter', 'claude', 'sentry'));
