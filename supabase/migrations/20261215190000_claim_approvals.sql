-- Approve by link: a copy of one claim (work items only, no bank details) and its receipt photos, so an approver
-- can open it in a browser and tap Approve or Send back. Only the claim-approval Edge Function touches these
-- (no policies). Links work with a random token; only its hash is kept. Everything is deleted 30 days after the
-- decision, or 45 days after it was sent if nobody answers.
create table public.claim_approvals (
  id uuid primary key default gen_random_uuid(),
  owner_hash text not null,
  view_hash text not null,
  claim jsonb not null,
  photo_paths text[] not null default '{}',
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'sentBack')),
  note text,
  approver_name text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  expires_at timestamptz not null default now() + interval '45 days',
  check (octet_length(claim::text) < 300000)
);
alter table public.claim_approvals enable row level security;
create index claim_approvals_expires on public.claim_approvals (expires_at);
create index claim_approvals_created on public.claim_approvals (created_at);

-- The photo bucket (Supabase Storage; skipped on a plain Postgres used for tests).
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('claim-photos', 'claim-photos', false, 4194304, array['image/jpeg', 'image/png'])
    on conflict (id) do nothing;
  end if;
end $$;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.claim_approvals to service_role;
    revoke all on public.claim_approvals from anon, authenticated;
  end if;
end $$;
