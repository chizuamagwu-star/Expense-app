// Approve by link: talks to the claim-approval function on the shared server.
import { approvalClaim, ApprovalClaim, ApprovalStatus } from '@/domain/approval';
import { Profile } from '@/domain/types';
import { Claim } from '@/domain/work';
import { server, serverConfigured } from './config';
import { approvalPhotos } from './approvalPhotos';
import type { PushAddress } from './reminders';

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!serverConfigured()) throw new Error('no server');
  const res = await fetch(`${server.url}/functions/v1/claim-approval`, {
    method: 'POST', headers: { apikey: server.key, Authorization: `Bearer ${server.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`server ${res.status}`);
  return (await res.json()) as T;
}

/** Sends the claim (work items and receipt photos) and returns its approval link and the claimant's own token. */
export async function sendForApproval(c: Claim, profile: Profile, siteUrl: string, notify?: (PushAddress & { url: string }) | null, warnings: Record<string, string> = {}): Promise<{ id: string; ownerToken: string; link: string }> {
  const photos = await approvalPhotos(c);
  const claim = approvalClaim(c, profile, new Set(c.lines.filter((_, i) => photos.some((p) => p.line === i)).map((l) => l.expense.id)), new Date(), warnings);
  const r = await call<{ id: string; ownerToken: string; viewToken: string }>({ action: 'create', claim, photos, ...(notify ? { notify } : {}) });
  return { id: r.id, ownerToken: r.ownerToken, link: `${siteUrl}/approve/${r.id}?t=${r.viewToken}` };
}

export const approvalStatus = (id: string, owner: string) =>
  call<{ status: ApprovalStatus; note: string | null; approverName: string | null; decidedAt: string | null }>({ action: 'status', id, owner });

export const withdrawApproval = (id: string, owner: string) => call<{ ok: boolean }>({ action: 'withdraw', id, owner });

export type ApprovalView = { claim: ApprovalClaim; photos: string[]; status: ApprovalStatus; note: string | null; approverName: string | null; decidedAt: string | null; expiresAt: string };
export const viewApproval = (id: string, t: string) => call<ApprovalView>({ action: 'view', id, t });
export const decideApproval = (id: string, t: string, decision: 'approved' | 'sentBack', note: string, approverName: string) =>
  call<{ status: ApprovalStatus }>({ action: 'decide', id, t, decision, note, approverName });
