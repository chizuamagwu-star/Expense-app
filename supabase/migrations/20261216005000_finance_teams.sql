-- Finance view: a finance team gets a private link (random token, only its hash kept) and a short team code.
-- Claimants who enter the code send their claims for approval to that team too, so finance sees them arrive,
-- with the approval record, and can mark them paid. A team's claims are kept 6 years after the answer
-- (HMRC's record-keeping period), and deleted with the team. Only the claim-approval Edge Function reads these.
create table public.finance_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  code text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  finance_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.finance_teams enable row level security;
create index finance_teams_created on public.finance_teams (created_at);

alter table public.claim_approvals
  add column if not exists team_id uuid references public.finance_teams (id) on delete cascade,
  add column if not exists paid_at timestamptz,
  add column if not exists events jsonb not null default '[]'::jsonb check (octet_length(events::text) < 20000);
create index if not exists claim_approvals_team on public.claim_approvals (team_id, created_at desc);

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.finance_teams to service_role;
    revoke all on public.finance_teams from anon, authenticated;
  end if;
end $$;

-- A claim sent again after a change is kept for the team as "withdrawn" (replaced), so finance keeps the history.
alter table public.claim_approvals drop constraint if exists claim_approvals_status_check;
alter table public.claim_approvals add constraint claim_approvals_status_check check (status in ('waiting', 'approved', 'sentBack', 'withdrawn'));
