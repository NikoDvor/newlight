CREATE TABLE public.growth_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  module text NOT NULL CHECK (module IN ('seo','ai_visibility')),
  name text NOT NULL,
  goal text,
  targets text[] NOT NULL DEFAULT '{}',
  plan text,
  start_date date,
  end_date date,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','paused','done')),
  is_private boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_campaigns TO authenticated;
GRANT ALL ON public.growth_campaigns TO service_role;
ALTER TABLE public.growth_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.growth_campaigns FOR ALL TO authenticated
USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read_public" ON public.growth_campaigns FOR SELECT TO authenticated
USING (private.user_has_client_access(auth.uid(), client_id) AND is_private = false);
CREATE INDEX growth_campaigns_client_module_status_idx ON public.growth_campaigns (client_id, module, status);
CREATE TRIGGER growth_campaigns_updated_at BEFORE UPDATE ON public.growth_campaigns
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

create or replace function public.growth_lead_funnel(_client_id uuid, _days int default 90)
returns table(source text, leads bigint, booked bigint, won bigint, won_value numeric)
language sql stable security invoker set search_path = public as $$
  with c as (
    select ct.id, coalesce(nullif(trim(ct.lead_source), ''), 'Unknown') as src
    from public.crm_contacts ct
    where ct.client_id = _client_id
      and ct.created_at >= now() - make_interval(days => greatest(_days, 1))
  )
  select c.src as source,
    count(*)::bigint as leads,
    (count(*) filter (where exists (
      select 1 from public.appointments a
      where a.contact_id = c.id and a.client_id = _client_id
        and coalesce(a.status, '') not in ('cancelled', 'canceled'))))::bigint as booked,
    (count(*) filter (where exists (
      select 1 from public.crm_deals d
      where d.contact_id = c.id and d.client_id = _client_id and d.pipeline_stage = 'closed_won')))::bigint as won,
    coalesce(sum((select sum(d.deal_value) from public.crm_deals d
      where d.contact_id = c.id and d.client_id = _client_id and d.pipeline_stage = 'closed_won')), 0)::numeric as won_value
  from c
  group by c.src
  order by leads desc;
$$;
REVOKE EXECUTE ON FUNCTION public.growth_lead_funnel(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.growth_lead_funnel(uuid, integer) TO authenticated;