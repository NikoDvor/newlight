ALTER TABLE public.nl_todos
  ADD COLUMN urgent boolean NOT NULL DEFAULT false,
  ADD COLUMN remind_at timestamptz NULL,
  ADD COLUMN reminded_at timestamptz NULL;

CREATE INDEX nl_todos_remind_at_idx
  ON public.nl_todos (remind_at)
  WHERE remind_at IS NOT NULL AND done_at IS NULL;