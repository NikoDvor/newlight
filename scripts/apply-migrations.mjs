#!/usr/bin/env node
// Dec 22 2026: applies every database migration to our own Supabase project (the move off Lovable Cloud).
// The repo has two migration folders: supabase/migrations (timestamped, Lovable era) and drizzle/migrations
// (0000_…, with times in meta/_journal.json). This merges both by time and applies the ones not yet recorded
// in public._nl_applied_migrations, each in its own transaction. Old project ref and anon key inside old files
// are swapped for the new ones.
//
// Env: DATABASE_URL (Supabase → Connect → session pooler URI), NEW_PROJECT_REF, NEW_ANON_KEY
// Flags: --list (print the order, touch nothing), --baseline (mark everything applied without running it,
//        for a database that already has the schema), --dry-run (print what would run).
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const OLD_REF = "irvrmkshjcyabjubihmp";
const root = process.cwd(); // run from the repo root
const args = new Set(process.argv.slice(2));

export function orderedMigrations() {
  const out = [];
  const sDir = join(root, "supabase/migrations");
  for (const f of readdirSync(sDir).filter((f) => f.endsWith(".sql"))) {
    const m = f.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
    if (!m) throw new Error(`Unexpected migration name ${f}`);
    out.push({ name: `supabase/${f}`, at: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]), path: join(sDir, f) });
  }
  const dDir = join(root, "drizzle/migrations");
  const journal = JSON.parse(readFileSync(join(dDir, "meta/_journal.json"), "utf8"));
  for (const e of journal.entries) out.push({ name: `drizzle/${e.tag}.sql`, at: e.when, path: join(dDir, `${e.tag}.sql`) });
  return out.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
}

function psql(sql, { quiet = true } = {}) {
  return execFileSync("psql", [process.env.DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-t", "-A", "-c", sql], { encoding: "utf8", stdio: ["ignore", "pipe", quiet ? "pipe" : "inherit"] });
}

function main() {
  const list = orderedMigrations();
  if (args.has("--list")) { for (const m of list) console.log(new Date(m.at).toISOString(), m.name); return; }
  for (const k of ["DATABASE_URL", "NEW_PROJECT_REF", "NEW_ANON_KEY"]) if (!process.env[k]) throw new Error(`${k} is not set`);
  psql("create table if not exists public._nl_applied_migrations (name text primary key, applied_at timestamptz not null default now()); alter table public._nl_applied_migrations enable row level security;");
  const done = new Set(psql("select name from public._nl_applied_migrations").split("\n").filter(Boolean));
  const todo = list.filter((m) => !done.has(m.name));
  console.log(`${list.length} migrations, ${done.size} already applied, ${todo.length} to go`);
  for (const m of todo) {
    if (args.has("--dry-run")) { console.log("would apply", m.name); continue; }
    if (!args.has("--baseline")) {
      let sql = readFileSync(m.path, "utf8").replaceAll(OLD_REF, process.env.NEW_PROJECT_REF);
      sql = sql.replace(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, (jwt) => {
        try { return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString()).ref === OLD_REF ? process.env.NEW_ANON_KEY : jwt; } catch { return jwt; }
      });
      sql = sql.replace(/-->\s*statement-breakpoint/g, "");
      console.log("applying", m.name);
      execFileSync("psql", [process.env.DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-X", "-q", "--single-transaction", "-f", "-"], { input: sql, stdio: ["pipe", "inherit", "inherit"] });
    }
    psql(`insert into public._nl_applied_migrations(name) values ('${m.name.replace(/'/g, "''")}') on conflict do nothing`);
  }
  console.log("done");
}

if (process.argv[1]?.endsWith("apply-migrations.mjs")) main();
