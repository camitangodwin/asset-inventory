-- Asset Inventory: initial schema
-- Reads: signed-in team members (RLS). Writes: only the Next.js server, using the
-- service role, after it has checked the user's session and role.

-- ---------------------------------------------------------------------------
-- Team members (who may use the app) and their role
-- ---------------------------------------------------------------------------
create table public.team_members (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  role        text not null default 'staff' check (role in ('admin', 'staff')),
  created_at  timestamptz not null default now()
);

-- Runs as owner so RLS policies can call it without recursion.
create or replace function public.is_team_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.team_members where user_id = auth.uid());
$$;

revoke all on function public.is_team_member() from public;
grant execute on function public.is_team_member() to authenticated;

-- ---------------------------------------------------------------------------
-- Departments and people (employees who hold assets)
-- ---------------------------------------------------------------------------
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 1 and 80),
  created_at  timestamptz not null default now()
);

create table public.people (
  id             uuid primary key default gen_random_uuid(),
  full_name      text not null check (char_length(full_name) between 1 and 120),
  email          text check (email is null or char_length(email) <= 200),
  employee_no    text check (employee_no is null or char_length(employee_no) <= 40),
  department_id  uuid references public.departments (id) on delete set null,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

create unique index people_email_key on public.people (lower(email)) where email is not null;
create index people_department_idx on public.people (department_id);
create index people_name_idx on public.people (lower(full_name));

-- ---------------------------------------------------------------------------
-- Assets
-- ---------------------------------------------------------------------------
create table public.assets (
  id              uuid primary key default gen_random_uuid(),
  asset_tag       text check (asset_tag is null or char_length(asset_tag) <= 40),
  computer_name   text check (computer_name is null or char_length(computer_name) <= 63),
  serial_number   text not null check (char_length(serial_number) between 1 and 80),
  model           text not null check (char_length(model) between 1 and 120),
  device_type     text not null check (char_length(device_type) between 1 and 40),
  status          text not null default 'vanilla'
                  check (status in ('assigned', 'it_spare', 'loaned', 'vanilla', 'in_repair', 'retired')),
  assigned_to     uuid references public.people (id) on delete set null,
  date_assigned   date,
  purchase_date   date,
  warranty_end    date,
  notes           text check (notes is null or char_length(notes) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create unique index assets_serial_key on public.assets (lower(serial_number));
create unique index assets_tag_key on public.assets (lower(asset_tag)) where asset_tag is not null;
create index assets_status_idx on public.assets (status);
create index assets_model_idx on public.assets (model);
create index assets_device_idx on public.assets (device_type);
create index assets_assigned_idx on public.assets (assigned_to);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger assets_touch before update on public.assets
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Asset history (who did what, when)
-- ---------------------------------------------------------------------------
create table public.asset_events (
  id           uuid primary key default gen_random_uuid(),
  asset_id     uuid not null references public.assets (id) on delete cascade,
  action       text not null
               check (action in ('created', 'updated', 'assigned', 'returned', 'loaned', 'status_changed', 'imported')),
  person_id    uuid references public.people (id) on delete set null,
  from_status  text,
  to_status    text,
  note         text check (note is null or char_length(note) <= 1000),
  actor_id     uuid references auth.users (id) on delete set null,
  actor_email  text,
  created_at   timestamptz not null default now()
);

create index asset_events_asset_idx on public.asset_events (asset_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security: team members can read; nobody writes from the browser
-- ---------------------------------------------------------------------------
alter table public.team_members enable row level security;
alter table public.departments  enable row level security;
alter table public.people       enable row level security;
alter table public.assets       enable row level security;
alter table public.asset_events enable row level security;

create policy "team reads team" on public.team_members
  for select to authenticated using (public.is_team_member());

create policy "team reads departments" on public.departments
  for select to authenticated using (public.is_team_member());

create policy "team reads people" on public.people
  for select to authenticated using (public.is_team_member());

create policy "team reads assets" on public.assets
  for select to authenticated using (public.is_team_member());

create policy "team reads history" on public.asset_events
  for select to authenticated using (public.is_team_member());

-- No insert/update/delete policies on purpose: the server uses the service role.
revoke insert, update, delete on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;
