-- Ticket #11: calls to Aperitif's shared alert router are logged like any other call
-- that leaves the app (HTTP log on System health). Additive: widens the allowed services.
alter table outbound_calls drop constraint if exists outbound_calls_service_check;
alter table outbound_calls add constraint outbound_calls_service_check check (service in ('hubspot', 'windsor', 'slack', 'router'));
