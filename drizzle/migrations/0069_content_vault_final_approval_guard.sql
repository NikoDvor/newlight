CREATE OR REPLACE FUNCTION private.svc_final_approval_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_payload jsonb;
  new_payload jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF private.is_admin_or_operator(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'svc_records' THEN
    old_payload := OLD.data;
    new_payload := NEW.data;
  ELSIF TG_TABLE_NAME = 'svc_assets' THEN
    old_payload := OLD.meta;
    new_payload := NEW.meta;
  ELSE
    RAISE EXCEPTION 'Unexpected table for content vault final approval guard: %', TG_TABLE_NAME;
  END IF;

  IF old_payload -> 'final_approved_at' IS DISTINCT FROM new_payload -> 'final_approved_at'
     OR old_payload -> 'final_approved_by' IS DISTINCT FROM new_payload -> 'final_approved_by'
     OR old_payload -> 'final_approved_name' IS DISTINCT FROM new_payload -> 'final_approved_name' THEN
    RAISE EXCEPTION 'Only NewLight staff can give the final approval';
  END IF;

  IF old_payload -> 'compliance' IS DISTINCT FROM new_payload -> 'compliance'
     AND COALESCE(new_payload -> 'compliance' ->> 'verdict', '') NOT IN ('blocked', 'needs_fixes', 'review', 'clear') THEN
    RAISE EXCEPTION 'Only NewLight staff can change the compliance verdict';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER svc_records_final_approval_guard
BEFORE UPDATE ON public.svc_records
FOR EACH ROW
EXECUTE FUNCTION private.svc_final_approval_guard();

CREATE TRIGGER svc_assets_final_approval_guard
BEFORE UPDATE ON public.svc_assets
FOR EACH ROW
EXECUTE FUNCTION private.svc_final_approval_guard();