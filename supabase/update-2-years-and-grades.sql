-- Update for a catalogue created with the first setup script.
-- Events lose their date; each photo gets a year and a grade.
-- Run once in Supabase: SQL Editor -> New query -> Run.

begin;

drop view if exists public.event_summaries;

alter table public.photos add column if not exists year integer;
alter table public.photos add column if not exists grade text;

-- Photos added before this update take the year of their event's old date.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'events' and column_name = 'event_date'
  ) then
    update public.photos p
    set year = extract(year from e.event_date)::int
    from public.events e
    where p.event_id = e.id and p.year is null;
  end if;
end $$;
update public.photos set year = extract(year from created_at)::int where year is null;
update public.photos set grade = 'maternelle' where grade is null;

alter table public.photos alter column year set not null;
alter table public.photos alter column grade set not null;
alter table public.photos drop constraint if exists photos_year_check;
alter table public.photos add constraint photos_year_check check (year between 2000 and 2200);
alter table public.photos drop constraint if exists photos_grade_check;
alter table public.photos add constraint photos_grade_check check (char_length(grade) between 1 and 40);

drop index if exists public.photos_event_id_idx;
create index photos_event_id_idx on public.photos (event_id, year desc, created_at);

drop index if exists public.events_title_date_key;
drop index if exists public.events_event_date_idx;
alter table public.events drop column if exists event_date;
create unique index if not exists events_title_key on public.events (lower(btrim(title)));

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

commit;

notify pgrst, 'reload schema';
