-- The 8 clients from the seed reference in docs/planning/tickets.md, flagged is_test.
-- Ticket #3 (test mode) takes this over and adds channel deals, budgets and AMs.
-- Safe to run more than once: rows are matched by name.
insert into clients (name, size_band, channels, is_test)
select v.name, v.band::size_band, v.channels, true
from (values
  ('Aussie Buckets', 'medium', array['google_ads', 'meta', 'microsoft']),
  ('Bargain Car Rentals', 'large', array['google_ads', 'meta', 'tiktok']),
  ('easyaml.com', 'small', array['google_ads', 'linkedin', 'meta', 'chatgpt', 'microsoft']),
  ('Leaselab', 'medium', array['google_ads', 'meta', 'microsoft', 'chatgpt']),
  ('MUJI', 'medium', array['meta', 'tiktok', 'google_ads']),
  ('White & Co.', 'medium', array['google_ads', 'meta']),
  ('Seeded Pinterest Co.', 'small', array['pinterest']),
  ('Seeded Reddit Co.', 'small', array['reddit'])
) as v(name, band, channels)
where not exists (select 1 from clients c where c.name = v.name and c.is_test);
