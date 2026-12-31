-- Dec 31 2026 (Niko): new firm booking links read as the firm and the person ("squarely-financial-michael"). Applied live; idempotent.
CREATE OR REPLACE FUNCTION public.firm_calendar_slug()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
declare base text; s text; n int := 1; firm text; who text;
begin
  if new.booking_slug is not null and trim(new.booking_slug) <> '' then
    new.booking_slug := lower(regexp_replace(trim(new.booking_slug), '[^a-zA-Z0-9]+', '-', 'g'));
  else
    select regexp_replace(coalesce(c.business_name, ''), '\s*[·(].*$', '') into firm from clients c where c.id = new.client_id;
    who := regexp_replace(coalesce(new.name, ''), '''?s\s+calendar.*$|\s+calendar.*$', '', 'i');
    who := split_part(trim(who), ' ', 1);
    base := trim(both '-' from lower(regexp_replace(trim(coalesce(firm, '') || ' ' || coalesce(who, '')), '[^a-zA-Z0-9]+', '-', 'g')));
    if base = '' then base := trim(both '-' from lower(regexp_replace(coalesce(new.name, 'calendar'), '[^a-zA-Z0-9]+', '-', 'g'))); end if;
    if base = '' then base := 'calendar'; end if;
    new.booking_slug := base;
  end if;
  s := new.booking_slug;
  while exists (select 1 from firm_bdr_calendars c where lower(c.booking_slug) = s and c.id <> new.id) loop
    n := n + 1; s := new.booking_slug || '-' || n;
  end loop;
  new.booking_slug := s;
  return new;
end $function$;
