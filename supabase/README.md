# Shared server (Supabase)

Holds the anonymous data students share and reads photos with AI. See `migrations/` for exactly what is stored.

- `monthly_totals`: per phone per month (random key that changes monthly), city, student type, category totals rounded to £5.
- `price_reports`: item, price, shop chain, area, week. Not used by the app yet.
- `read-photo` function: sends a photo to Claude Haiku 5.5 and returns what it read. Photos are not stored.
  A daily cap (`DAILY_PHOTO_CAP`, default 300) protects the AI credit.

## One-time setup

1. In Supabase: Project Settings > Edge Functions > Secrets, add `ANTHROPIC_API_KEY` (from console.anthropic.com).
   Optionally add `DAILY_PHOTO_CAP`.
2. In GitHub: Settings > Secrets and variables > Actions, add
   - `SUPABASE_PROJECT_REF`: the part of the project URL before `.supabase.co`
   - `SUPABASE_DB_PASSWORD`: the database password chosen when creating the project
   - `SUPABASE_ACCESS_TOKEN`: from supabase.com/dashboard/account/tokens
3. Run the "Shared server" workflow (Actions tab > Shared server > Run workflow). It tests, then deploys.
4. Put the project URL and the anon/publishable key in `app/.env` (see `app/.env.example`).

## Tests

`supabase/tests/shared_data_test.sql` checks the privacy thresholds (20+ people for averages, 3+ for prices),
rounding, and that the app can't read raw rows. CI runs it against Postgres 16 on every change.
