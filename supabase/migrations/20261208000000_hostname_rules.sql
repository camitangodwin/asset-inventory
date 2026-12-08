-- Hostname sequences: each device type gets a prefix + zero-padded number,
-- e.g. Laptop -> SGSNGNBK0001, Desktop -> SGSNGWKS0001, Desktop (Tiny) -> SGSNGWKSTINY01.
-- Safe to run more than once.

create table if not exists public.hostname_rules (
  device_type  text primary key check (char_length(device_type) between 1 and 40),
  prefix       text not null check (prefix ~ '^[A-Z0-9-]{1,40}$'),
  digits       int  not null default 4 check (digits between 1 and 8),
  -- Lowest number to hand out next. The real next number is also pushed past
  -- any hostname already in the assets table, so manual entries never collide.
  next_number  int  not null default 1 check (next_number >= 1),
  updated_at   timestamptz not null default now()
);

create unique index if not exists hostname_rules_prefix_key on public.hostname_rules (prefix);

alter table public.hostname_rules enable row level security;

drop policy if exists "team can read hostname rules" on public.hostname_rules;
create policy "team can read hostname rules" on public.hostname_rules
  for select to authenticated using (public.is_team_member());

-- Writes only go through the server (service role).
revoke insert, update, delete on public.hostname_rules from anon, authenticated;
revoke all on public.hostname_rules from anon;

insert into public.hostname_rules (device_type, prefix, digits) values
  ('Desktop',        'SGSNGWKS',     4),
  ('Laptop',         'SGSNGNBK',     4),
  ('Desktop (Tiny)', 'SGSNGWKSTINY', 2)
on conflict (device_type) do nothing;

create index if not exists assets_computer_name_idx on public.assets (upper(computer_name));

-- Highest number already used for a rule, read from assets.computer_name.
create or replace function public.hostname_max_used(p_prefix text, p_digits int)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(max(substring(upper(computer_name) from char_length(p_prefix) + 1)::int), 0)
  from public.assets
  where upper(computer_name) ~ ('^' || p_prefix || '[0-9]{' || p_digits || '}$');
$$;

-- Read-only view of what each rule will hand out next (for the "Next hostname" panel).
create or replace function public.hostname_preview()
returns table (device_type text, prefix text, digits int, next_number int, next_hostname text, used_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.device_type, r.prefix, r.digits, n.next_num,
         r.prefix || lpad(n.next_num::text, r.digits, '0'),
         (select count(*) from public.assets a
           where upper(a.computer_name) ~ ('^' || r.prefix || '[0-9]{' || r.digits || '}$'))
  from public.hostname_rules r
  cross join lateral (
    select greatest(r.next_number, public.hostname_max_used(r.prefix, r.digits) + 1) as next_num
  ) n
  order by r.device_type;
$$;

-- Hands out p_count hostnames for a device type and moves the counter forward.
-- The row lock makes two people saving at the same moment get different numbers.
create or replace function public.allocate_hostnames(p_device_type text, p_count int default 1)
returns setof text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.hostname_rules;
  start_num int;
begin
  if p_count is null or p_count < 1 or p_count > 1000 then
    raise exception 'count must be between 1 and 1000';
  end if;

  select * into r from public.hostname_rules where device_type = p_device_type for update;
  if not found then
    return;
  end if;

  start_num := greatest(r.next_number, public.hostname_max_used(r.prefix, r.digits) + 1);
  if start_num + p_count - 1 >= power(10, r.digits) then
    raise exception 'hostname sequence for % is full (% digits)', r.device_type, r.digits;
  end if;

  update public.hostname_rules
     set next_number = start_num + p_count, updated_at = now()
   where device_type = r.device_type;

  return query
    select r.prefix || lpad(g::text, r.digits, '0')
    from generate_series(start_num, start_num + p_count - 1) g;
end;
$$;

-- Only the server (service role) may call these.
revoke all on function public.hostname_max_used(text, int) from public, anon, authenticated;
revoke all on function public.hostname_preview() from public, anon, authenticated;
revoke all on function public.allocate_hostnames(text, int) from public, anon, authenticated;
grant execute on function public.hostname_max_used(text, int) to service_role;
grant execute on function public.hostname_preview() to service_role;
grant execute on function public.allocate_hostnames(text, int) to service_role;

-- Distinct model list for filters (one small query instead of reading every asset).
create or replace function public.asset_models()
returns setof text
language sql
stable
security invoker
set search_path = public
as $$
  select distinct model from public.assets where model is not null and model <> '' order by model;
$$;
revoke all on function public.asset_models() from public, anon;
grant execute on function public.asset_models() to authenticated, service_role;
