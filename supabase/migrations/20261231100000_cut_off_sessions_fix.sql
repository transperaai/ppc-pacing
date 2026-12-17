-- Fix for the emergency cut-off (ticket #23, Sentry PPC-PACING-D): Supabase's safe-update guard
-- refuses a DELETE with no WHERE clause, so ending every session failed with
-- "DELETE requires a WHERE clause". Same function, with an explicit WHERE that matches every row.
create or replace function cut_off_sessions() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from auth.sessions where true;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function cut_off_sessions() from public, anon, authenticated;
grant execute on function cut_off_sessions() to service_role;
