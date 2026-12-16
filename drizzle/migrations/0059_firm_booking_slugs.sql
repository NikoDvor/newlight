-- Firm booking links (Dec 16 2026): every firm calendar gets its own link name, unique across all firms,
-- so /meet/<name> always opens one salesperson's calendar.
create or replace function public.firm_calendar_slug()
returns trigger language plpgsql set search_path = public as $$
declare base text; s text; n int := 1;
begin
  if new.booking_slug is not null and trim(new.booking_slug) <> '' then
    new.booking_slug := lower(regexp_replace(trim(new.booking_slug), '[^a-zA-Z0-9]+', '-', 'g'));
  else
    base := trim(both '-' from lower(regexp_replace(coalesce(new.name, 'calendar'), '[^a-zA-Z0-9]+', '-', 'g')));
    if base = '' then base := 'calendar'; end if;
    new.booking_slug := base;
  end if;
  s := new.booking_slug;
  while exists (select 1 from firm_bdr_calendars c where lower(c.booking_slug) = s and c.id <> new.id) loop
    n := n + 1; s := new.booking_slug || '-' || n;
  end loop;
  new.booking_slug := s;
  return new;
end $$;
revoke all on function public.firm_calendar_slug() from public, anon, authenticated;
drop trigger if exists firm_calendar_slug on public.firm_bdr_calendars;
create trigger firm_calendar_slug before insert or update of booking_slug, name on public.firm_bdr_calendars
  for each row execute function public.firm_calendar_slug();

-- Existing calendars without a link name (or sharing one) get one now.
update firm_bdr_calendars set booking_slug = null where booking_slug is null or trim(booking_slug) = '';
update firm_bdr_calendars c set booking_slug = c.booking_slug
where exists (select 1 from firm_bdr_calendars d where lower(d.booking_slug) = lower(c.booking_slug) and d.id < c.id);

create unique index if not exists firm_bdr_calendars_booking_slug_unique on public.firm_bdr_calendars (lower(booking_slug)) where booking_slug is not null;
