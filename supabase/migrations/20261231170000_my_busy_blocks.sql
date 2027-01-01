-- Dec 31 2026 (Niko): a person's own outside calendar shown on their app calendar as busy blocks. Applied live; idempotent.
create or replace function public.my_busy_blocks(p_from timestamptz, p_to timestamptz)
returns table(starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select b.starts_at, b.ends_at from calendar_busy b
   where b.user_id = auth.uid() and b.ends_at > p_from and b.starts_at < p_to
   order by b.starts_at limit 2000
$$;
revoke all on function public.my_busy_blocks(timestamptz, timestamptz) from public, anon;
grant execute on function public.my_busy_blocks(timestamptz, timestamptz) to authenticated;
