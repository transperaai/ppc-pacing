-- Slack command answers reach real Slack in test mode (Austin, 18 Dec 2026).
-- Widens the HTTP log's rule "test mode never records a real call" by one exception: the
-- answer to a slash command that real Slack sent and signed, posted to that command's own
-- one-off response_url. Every other call in test mode is still answered from a fake.
alter table outbound_calls drop constraint if exists outbound_calls_check;
alter table outbound_calls add constraint outbound_calls_check
  check (not test_mode or fake or (service = 'slack' and url like 'https://hooks.slack.com/commands/%'));
