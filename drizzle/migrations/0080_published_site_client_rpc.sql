create or replace function public.published_site_client(p_slug text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select c.id from public.clients c
  where c.workspace_slug = p_slug
    and exists (select 1 from public.website_sites w where w.client_id = c.id and w.publish_status = 'published')
  limit 1
$$;
revoke all on function public.published_site_client(text) from public;
grant execute on function public.published_site_client(text) to anon, authenticated;