// Approve by link: talks to the claim-approval function on the shared server.
import { approvalClaim, ApprovalClaim, ApprovalStatus } from '@/domain/approval';
import { FinanceClaim, FinanceEvent, Usage } from '@/domain/finance';
import { Profile } from '@/domain/types';
import { Claim } from '@/domain/work';
import { server, serverConfigured } from './config';
import { approvalPhotos } from './approvalPhotos';
import { applyStatus, claimsToCheck } from '@/domain/approvalLog';
import { getState, update } from '@/state/store';
import type { PushAddress } from './reminders';

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!serverConfigured()) throw new Error('no server');
  const res = await fetch(`${server.url}/functions/v1/claim-approval`, {
    method: 'POST', headers: { apikey: server.key, Authorization: `Bearer ${server.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`server ${res.status}`);
  return (await res.json()) as T;
}

export type SendOptions = {
  notify?: (PushAddress & { url: string }) | null; warnings?: Record<string, string>; teamCode?: string;
  approverEmail?: string; previous?: ApprovalClaim['previous'];
};
/** Sends the claim (work items and receipt photos) and returns its approval link and the claimant's own token. */
export async function sendForApproval(c: Claim, profile: Profile, siteUrl: string, o: SendOptions = {}): Promise<{ id: string; ownerToken: string; link: string; team: boolean }> {
  const photos = await approvalPhotos(c);
  const ids = new Set(c.lines.filter((_, i) => photos.some((p) => p.line === i)).map((l) => l.expense.id));
  const claim = approvalClaim(c, profile, ids, new Date(), o.warnings, { approverEmail: o.approverEmail, previous: o.previous });
  const r = await call<{ id: string; ownerToken: string; viewToken: string; team?: boolean }>({ action: 'create', claim, photos, ...(o.notify ? { notify: o.notify } : {}), ...(o.teamCode ? { teamCode: o.teamCode } : {}) });
  return { id: r.id, ownerToken: r.ownerToken, link: `${siteUrl}/approve/${r.id}?t=${r.viewToken}`, team: !!r.team };
}

export const approvalStatus = (id: string, owner: string) =>
  call<{ status: ApprovalStatus | 'withdrawn'; note: string | null; approverName: string | null; decidedAt: string | null; paidAt?: string | null; financeApprovedAt?: string | null; financeQuestion?: string | null }>({ action: 'status', id, owner });

/**
 * Checks every claim still waiting for an answer (or approved, not yet paid) and keeps the answer on this phone.
 * Runs when the app opens, so answers are saved before the server deletes them 30 days later.
 */
export async function syncApprovals(): Promise<void> {
  for (const c of claimsToCheck(getState())) {
    try { const r = await approvalStatus(c.id, c.ownerToken); update((s) => applyStatus(s, c.key, r)); } catch { /* offline or gone: keep what we know */ }
  }
}

export const withdrawApproval = (id: string, owner: string) => call<{ ok: boolean }>({ action: 'withdraw', id, owner });

export type ApprovalView = { claim: ApprovalClaim; photos: string[]; status: ApprovalStatus; note: string | null; approverName: string | null; decidedAt: string | null; expiresAt: string };
export const viewApproval = (id: string, t: string) => call<ApprovalView>({ action: 'view', id, t });
export const decideApproval = (id: string, t: string, decision: 'approved' | 'sentBack', note: string, approverName: string) =>
  call<{ status: ApprovalStatus }>({ action: 'decide', id, t, decision, note, approverName });

// ---- Finance teams ----
export const createTeam = (name: string) => call<{ team: string; code: string; financeToken: string; name: string }>({ action: 'team_create', name });
export const checkTeam = (code: string) => call<{ name: string }>({ action: 'team_check', code });
export const financeList = (team: string, t: string) => call<{ team: { name: string; code: string }; usage?: Usage; claims: FinanceClaim[] }>({ action: 'finance_list', team, t });
export const financeApprove = (team: string, t: string, id: string) => call<{ financeApprovedAt: string; events: FinanceEvent[] }>({ action: 'finance_approve', team, t, id });
export const financeSendBack = (team: string, t: string, id: string, note: string) => call<{ status: 'sentBack'; events: FinanceEvent[] }>({ action: 'finance_sendback', team, t, id, note });
export const financePhotos = (team: string, t: string, id: string) => call<{ photos: string[] }>({ action: 'finance_photos', team, t, id });
export const financePaid = (team: string, t: string, id: string) => call<{ paidAt: string }>({ action: 'finance_paid', team, t, id });
export const financeAsk = (team: string, t: string, id: string, question: string) => call<{ events: FinanceEvent[] }>({ action: 'finance_ask', team, t, id, question });
