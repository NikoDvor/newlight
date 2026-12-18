DROP POLICY IF EXISTS "Client users manage own social_posts" ON public.social_posts;
CREATE POLICY "Client users read own social_posts" ON public.social_posts
  FOR SELECT TO authenticated
  USING (private.user_has_client_access((select auth.uid()), client_id));

DROP POLICY IF EXISTS "Client users manage own ad_campaigns" ON public.ad_campaigns;
CREATE POLICY "Client users read own ad_campaigns" ON public.ad_campaigns
  FOR SELECT TO authenticated
  USING (private.user_has_client_access((select auth.uid()), client_id));

DROP POLICY IF EXISTS "Client users manage own seo_keywords" ON public.seo_keywords;
CREATE POLICY "Client users read own seo_keywords" ON public.seo_keywords
  FOR SELECT TO authenticated
  USING (private.user_has_client_access((select auth.uid()), client_id));

DROP POLICY IF EXISTS "clients_client_websites" ON public.client_websites;
CREATE POLICY "clients_read_client_websites" ON public.client_websites
  FOR SELECT TO authenticated
  USING (private.user_has_client_access((select auth.uid()), client_id));