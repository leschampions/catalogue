-- Photo catalogue schema. Run this once in your Supabase project: SQL Editor -> New query -> Run.

create type public.app_role as enum ('staff');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles where user_id = _user_id and role = _role
  )
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Users can read their own roles"
on public.user_roles for select to authenticated
using (user_id = auth.uid());

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  created_at timestamptz not null default now()
);
-- An event (for example a yearly parade) exists once and is reused every year.
create unique index events_title_key on public.events (lower(btrim(title)));
grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;
grant all on public.events to service_role;
alter table public.events enable row level security;

create policy "Anyone can view events"
on public.events for select to anon, authenticated using (true);
create policy "Staff can add events"
on public.events for insert to authenticated
with check (public.has_role(auth.uid(), 'staff'));
create policy "Staff can edit events"
on public.events for update to authenticated
using (public.has_role(auth.uid(), 'staff'))
with check (public.has_role(auth.uid(), 'staff'));
create policy "Staff can delete events"
on public.events for delete to authenticated
using (public.has_role(auth.uid(), 'staff'));

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  public_id text not null unique,
  url text not null,
  -- Each photo says which year and which grade it is from.
  year integer not null check (year between 2000 and 2200),
  grade text not null check (char_length(grade) between 1 and 40),
  width integer,
  height integer,
  created_at timestamptz not null default now()
);
create index photos_event_id_idx on public.photos (event_id, year desc, created_at);
grant select on public.photos to anon, authenticated;
grant insert, delete on public.photos to authenticated;
grant all on public.photos to service_role;
alter table public.photos enable row level security;

create policy "Anyone can view photos"
on public.photos for select to anon, authenticated using (true);
create policy "Staff can add photos"
on public.photos for insert to authenticated
with check (public.has_role(auth.uid(), 'staff'));
create policy "Staff can delete photos"
on public.photos for delete to authenticated
using (public.has_role(auth.uid(), 'staff'));

-- One row per event with its photo count and a cover photo, for the catalogue page.
create view public.event_summaries with (security_invoker = true) as
select
  e.id,
  e.title,
  e.description,
  (select count(*) from public.photos p where p.event_id = e.id)::int as photo_count,
  (select p.url from public.photos p where p.event_id = e.id order by p.year desc, p.created_at limit 1) as cover_url,
  coalesce(
    (select array_agg(distinct p.year order by p.year desc) from public.photos p where p.event_id = e.id),
    '{}'
  ) as years
from public.events e;
grant select on public.event_summaries to anon, authenticated;
grant all on public.event_summaries to service_role;

-- To make someone staff: create their account under Authentication -> Users -> Add user,
-- then run this with their email address:
--
--   insert into public.user_roles (user_id, role)
--   select id, 'staff' from auth.users where email = 'teacher@example.com';
