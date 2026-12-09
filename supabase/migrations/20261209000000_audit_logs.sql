-- Audit log: who did what, when, from where.
-- Written only by the Next.js server (service role) after it has checked the user.
-- Admins can read it. Nobody can edit or delete rows, not even the service role.

create table public.audit_logs (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  actor_id      uuid,                 -- no foreign key: the log survives when a user is removed
  actor_email   text check (actor_email is null or char_length(actor_email) <= 200),
  action        text not null check (action ~ '^[a-z_]+\.[a-z_]+$' and char_length(action) <= 60),
  entity_type   text not null check (char_length(entity_type) <= 40),
  entity_id     text check (entity_id is null or char_length(entity_id) <= 80),
  entity_label  text check (entity_label is null or char_length(entity_label) <= 200),
  summary       text not null check (char_length(summary) <= 500),
  changes       jsonb,
  ip            text check (ip is null or char_length(ip) <= 64)
);

create index audit_logs_created_idx on public.audit_logs (created_at desc, id desc);
create index audit_logs_actor_idx   on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx  on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_action_idx  on public.audit_logs (action, created_at desc);

-- Admin check for RLS (runs as owner so it can read team_members).
create or replace function public.is_team_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.team_members where user_id = auth.uid() and role = 'admin');
$$;

revoke all on function public.is_team_admin() from public;
grant execute on function public.is_team_admin() to authenticated;

alter table public.audit_logs enable row level security;

create policy "admins read audit log" on public.audit_logs
  for select to authenticated using (public.is_team_admin());

-- Append-only: block edits and deletes for everyone, including the service role.
create or replace function public.audit_logs_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only';
end;
$$;

create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function public.audit_logs_append_only();

revoke insert, update, delete, truncate on public.audit_logs from anon, authenticated;
revoke update, delete, truncate on public.audit_logs from service_role;
grant select, insert on public.audit_logs to service_role;
grant select on public.audit_logs to authenticated;
