-- NewLight's own webinars are admin-owned (client_id NULL).
ALTER TABLE public.webinar_events ALTER COLUMN client_id DROP NOT NULL;

-- The webinar reminder / follow-up scans copy the webinar's client_id into these two logs,
-- so they must accept admin-owned (NULL) rows too. Existing policies are unchanged:
-- admins/operators see everything, client users only rows of their own client.
ALTER TABLE public.notification_send_log ALTER COLUMN client_id DROP NOT NULL;
ALTER TABLE public.automation_events ALTER COLUMN client_id DROP NOT NULL;