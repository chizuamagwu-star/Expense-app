-- Finance approval: after the manager approves, finance checks the claim and approves it for payment. That's
-- the step a team's bundle counts. Each team has a bundle size and a contract year that starts on year_start.
alter table public.claim_approvals add column if not exists finance_approved_at timestamptz;
create index if not exists claim_approvals_team_fin on public.claim_approvals (team_id, finance_approved_at);
alter table public.finance_teams
  add column if not exists bundle_claims integer not null default 1000 check (bundle_claims > 0),
  add column if not exists year_start timestamptz not null default now();
