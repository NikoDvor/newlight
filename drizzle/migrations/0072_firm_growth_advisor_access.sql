CREATE OR REPLACE FUNCTION public.firm_my_checkins(p_client_id uuid)
RETURNS TABLE(id uuid, starts_at timestamptz, ends_at timestamptz, zoom_join_url text, reschedule_token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  select e.id, e.starts_at, e.ends_at, e.zoom_join_url, e.metadata->>'reschedule_token'
  from public.bdr_calendar_events e
  where e.client_id = p_client_id
    and e.meeting_kind = 'service'
    and e.starts_at > now()
    and coalesce(e.attendance, 'pending') not in ('cancelled', 'rescheduled')
    and (private.is_admin_or_operator(auth.uid()) or private.firm_member(auth.uid(), p_client_id))
  order by e.starts_at
  limit 5
$$;

REVOKE ALL ON FUNCTION public.firm_my_checkins(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.firm_my_checkins(uuid) TO authenticated, service_role;

-- social_posts → 'social-media'
CREATE POLICY "Firm collab insert social_posts" ON public.social_posts FOR INSERT TO authenticated
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'social-media'));
CREATE POLICY "Firm collab update social_posts" ON public.social_posts FOR UPDATE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'social-media'))
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'social-media'));
CREATE POLICY "Firm collab delete social_posts" ON public.social_posts FOR DELETE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'social-media'));

-- ad_campaigns → 'ads'
CREATE POLICY "Firm collab insert ad_campaigns" ON public.ad_campaigns FOR INSERT TO authenticated
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'ads'));
CREATE POLICY "Firm collab update ad_campaigns" ON public.ad_campaigns FOR UPDATE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'ads'))
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'ads'));
CREATE POLICY "Firm collab delete ad_campaigns" ON public.ad_campaigns FOR DELETE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'ads'));

-- seo_keywords → 'seo'
CREATE POLICY "Firm collab insert seo_keywords" ON public.seo_keywords FOR INSERT TO authenticated
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'seo'));
CREATE POLICY "Firm collab update seo_keywords" ON public.seo_keywords FOR UPDATE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'seo'))
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'seo'));
CREATE POLICY "Firm collab delete seo_keywords" ON public.seo_keywords FOR DELETE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'seo'));

-- client_websites → 'website'
CREATE POLICY "Firm collab insert client_websites" ON public.client_websites FOR INSERT TO authenticated
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'website'));
CREATE POLICY "Firm collab update client_websites" ON public.client_websites FOR UPDATE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'website'))
  WITH CHECK (private.svc_can_collab((select auth.uid()), client_id, 'website'));
CREATE POLICY "Firm collab delete client_websites" ON public.client_websites FOR DELETE TO authenticated
  USING (private.svc_can_collab((select auth.uid()), client_id, 'website'));