# Supabase (Jubeline)

Every database change is a file in `migrations/`. Nothing is changed by hand in the dashboard SQL editor, so the repo always says what the live database looks like.

```
supabase/
  config.jsonc        local CLI settings (no secrets)
  migrations/         forward changes, one file each, applied in filename order
  rollbacks/          the undo for each migration, same timestamp, ending .down.sql
```

Secrets stay out of git: `.env*` and `supabase/.temp/` are ignored. The CLI is run with `npx supabase@latest ...`, nothing needs installing.

## One-time setup (on your PC)

```powershell
npx supabase@latest login
npx supabase@latest link --project-ref odnsyjxbpunppsmvrbfw
```

`login` opens the browser for an access token. `link` asks for the database password (Supabase dashboard, Project Settings, Database). The ref is the Jubeline project, the one in `SUPABASE_PROJECT_URL`, not Sukat-staging.

## Making a change

1. Create the file: `npx supabase@latest migration new add_something`
2. Write the change in it, and write its undo in `rollbacks/<same timestamp>_add_something.down.sql`.
3. Preview what would run: `npx supabase@latest db push --dry-run`
4. Take a data backup first if the change drops or rewrites anything: `npx supabase@latest db dump --data-only -f backup.sql` (do not commit it).
5. Apply it: `npx supabase@latest db push`

## Going back to the previous version

Migrations only move forward, so a rollback is a new migration that holds the undo:

1. `npx supabase@latest migration new revert_add_something`
2. Paste the contents of the bad migration's `rollbacks/*.down.sql` into it.
3. `npx supabase@latest db push --dry-run`, then `npx supabase@latest db push`.

History stays a straight line, and the revert is itself reviewable. If a migration failed halfway and was recorded wrong, `npx supabase@latest migration repair --status reverted <timestamp>` fixes the history table without touching data.

## Notes

- Tables that already exist in the live project are not in `migrations/` yet. Capture them once with `npx supabase@latest db pull` after linking, so the repo starts from the real schema.
- `20261219100000_phase3.sql` is the Phase 3 migration and its undo is in `rollbacks/`. It is dated after the baseline so it applies in order.
