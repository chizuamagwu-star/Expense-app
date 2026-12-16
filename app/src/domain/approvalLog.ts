// Approval answers kept on the phone. The server deletes a claim 30 days after it's answered (unless it's on a finance
// team), so the claimant's phone keeps the answer, and the approver's phone keeps a log of every claim they answered.
import { ApprovalClaim, ApprovalStatus } from './approval';
import { setClaimMeta } from './claimSections';
import { AppState } from './types';
import { markPaid } from './work';

export type ServerStatus = {
  status: ApprovalStatus | 'withdrawn'; note: string | null; approverName: string | null; decidedAt: string | null;
  paidAt?: string | null; financeApprovedAt?: string | null; financeQuestion?: string | null;
};

/** Copies the server's answer onto the claim on this phone. Nothing changes if the answer is the same. */
export function applyStatus(state: AppState, key: string, r: ServerStatus): AppState {
  const a = state.claims?.[key]?.approval;
  if (!a || r.status === 'withdrawn') return state;
  let s = state;
  const q = r.financeQuestion ?? undefined, fin = r.financeApprovedAt ?? undefined;
  if (r.status !== a.status || (r.note ?? undefined) !== a.note || (r.approverName ?? undefined) !== a.approverName || q !== a.financeQuestion || fin !== a.financeApprovedAt || (r.decidedAt ?? undefined) !== a.decidedAt) {
    s = setClaimMeta(s, key, { approval: { ...a, status: r.status, note: r.note ?? undefined, decidedAt: r.decidedAt ?? undefined, approverName: r.approverName ?? undefined, financeQuestion: q, financeApprovedAt: fin } });
  }
  // Finance marked it paid: the claim moves to Paid back.
  if (r.paidAt && !s.claims?.[key]?.paidAt) s = markPaid(s, key, true, new Date(r.paidAt));
  return s;
}

/** Claims whose answer could still change on the server: waiting, or approved but not yet paid. */
export const claimsToCheck = (state: AppState): { key: string; id: string; ownerToken: string }[] =>
  Object.entries(state.claims ?? {}).flatMap(([key, m]) => {
    const a = m?.approval;
    return a && (a.status === 'waiting' || (a.status === 'approved' && !m.paidAt)) ? [{ key, id: a.id, ownerToken: a.ownerToken }] : [];
  });

/** One claim this phone's owner approved or sent back, as the approver. */
export type Handled = {
  id: string; at: string; decision: ApprovalStatus; note: string; approverName: string;
  claimant: string; staffId: string | null; purpose: string; payer: string | null; totalPence: number; vatPence: number;
  items: number; from: string; to: string; dated: boolean; costCentre: string | null; project: string | null;
};

export function handledFrom(id: string, c: ApprovalClaim, decision: ApprovalStatus, note: string, approverName: string, at: Date): Handled {
  return {
    id, at: at.toISOString(), decision, note, approverName, claimant: c.claimant, staffId: c.staffId, purpose: c.purpose, payer: c.payer,
    totalPence: c.totalPence, vatPence: c.vatPence, items: c.lines.length, from: c.from, to: c.to, dated: c.dated, costCentre: c.costCentre, project: c.project,
  };
}

/** Adds an answer to the approver's log (newest first; answering the same claim again replaces it), and remembers their name. */
export function recordHandled(state: AppState, h: Handled): AppState {
  return {
    ...state,
    approvalsHandled: [h, ...(state.approvalsHandled ?? []).filter((x) => x.id !== h.id)],
    ...(h.approverName ? { approverName: h.approverName } : {}),
  };
}

/** Totals for the top of the log. */
export function handledTotals(list: Handled[]) {
  const ok = list.filter((h) => h.decision === 'approved');
  return { approved: ok.length, approvedPence: ok.reduce((t, h) => t + h.totalPence, 0), sentBack: list.filter((h) => h.decision === 'sentBack').length };
}

/** Rows for the Excel download. */
export const handledRows = (list: Handled[]) => list.map((h) => ({
  answeredOn: h.at.slice(0, 10), decision: h.decision === 'approved' ? 'Approved' : 'Sent back', claimant: h.claimant, staffId: h.staffId ?? '',
  claim: h.purpose, payer: h.payer ?? '', dates: h.dated ? (h.from === h.to ? h.from : `${h.from} to ${h.to}`) : '', items: h.items,
  totalPence: h.totalPence, vatPence: h.vatPence, costCentre: h.costCentre ?? '', project: h.project ?? '', note: h.note, approvedAs: h.approverName,
}));
