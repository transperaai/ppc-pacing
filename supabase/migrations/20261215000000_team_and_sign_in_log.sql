-- Ticket #1: Team (app users with roles) and the sign-in log (A18).
-- The browser never reads these tables directly: RLS is on with no policies,
-- so only the server (service role, after its own role check) can touch them.

create type app_role as enum ('viewer', 'editor', 'admin');

create table app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text,
  role app_role not null default 'viewer',
  active boolean not null default true,
  auth_user_id uuid unique,
  is_account_manager boolean not null default false,
  is_escalation_contact boolean not null default false,
  slack_user_id text,
  invited_by uuid references app_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index app_users_auth_user_id_idx on app_users (auth_user_id);

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger app_users_updated_at before update on app_users
  for each row execute function set_updated_at();

create type sign_in_event as enum ('sign_in', 'sign_out', 'refused', 'forced_sign_out');

-- Append-only: no update or delete grants, rows are never changed.
create table sign_in_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references app_users (id),
  email text not null,
  event sign_in_event not null,
  reason text,
  by_user_id uuid references app_users (id)
);

create index sign_in_log_at_idx on sign_in_log (at desc);

alter table app_users enable row level security;
alter table sign_in_log enable row level security;

revoke all on app_users, sign_in_log from anon, authenticated;
revoke update, delete, truncate on sign_in_log from service_role;
