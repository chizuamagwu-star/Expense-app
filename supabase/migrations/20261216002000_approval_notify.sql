-- Approve by link: the claimant's browser push address, so their phone hears when the approver answers.
-- Only the push address and the page to open are kept, with the approval, and deleted with it.
alter table public.claim_approvals add column if not exists notify jsonb
  check (notify is null or octet_length(notify::text) < 2000);
