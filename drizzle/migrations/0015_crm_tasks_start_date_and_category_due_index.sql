ALTER TABLE public.crm_tasks ADD COLUMN start_date timestamptz;

CREATE INDEX IF NOT EXISTS crm_tasks_task_category_due_date_idx
  ON public.crm_tasks (task_category, due_date);