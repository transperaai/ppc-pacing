-- Supabase security advisor (17 Dec): set_updated_at had a mutable search_path. Pin it to empty.
-- Its body only calls now(), which is always found, so the triggers behave exactly as before.
-- No data changes.
alter function public.set_updated_at() set search_path = '';
