# Live schema export (Dec 22 2026)

`schema-2026-12-22.json` is the exact structure of the live Lovable Cloud database (tables, functions, policies, grants,
triggers, buckets, cron jobs) read from its catalogs. The repo's migration files are missing objects Lovable created
directly, so the new Supabase project is built from this export instead. No data and no secrets are in it (only the
public anon/publishable keys, which are swapped for the new project's on import).
