// The finance view: every claim a finance team's staff sent for approval, with the approval record, warnings
// and whether it's been paid. Pure: the screens and the Excel download use these.
import { ApprovalClaim } from './approval';
import { showVatNumber } from './vat';
import { format, money } from './money';

export type FinanceStatus = 'waiting' | 'approved' | 'sentBack' | 'withdrawn';
export type FinanceEvent = { at: string; text: string };
export type FinanceClaim = {
  id: string; claim: ApprovalClaim; status: FinanceStatus; note: string | null; approverName: string | null;
  createdAt: string; decidedAt: string | null; paidAt: string | null; events: FinanceEvent[]; photoCount: number;
  /** Finance checked it and approved it for payment: the step a team's bundle counts. */
  financeApprovedAt?: string | null;
};
export type Usage = { used: number; bundle: number; since: string };
export type Stage = 'toCheck' | 'toPay' | 'waiting' | 'sentBack' | 'paid' | 'replaced';
export type Flag = { tone: 'danger' | 'warn' | 'info'; title: string; text: string };
export type Filter = 'all' | Stage | 'look';

const gbp = (p: number) => format(money(p));
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });
export const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });

export function stageOf(f: FinanceClaim): Stage {
  if (f.status === 'withdrawn') return 'replaced';
  if (f.paidAt) return 'paid';
  if (f.status === 'approved') return f.financeApprovedAt ? 'toPay' : 'toCheck';
  return f.status === 'sentBack' ? 'sentBack' : 'waiting';
}
export const STAGE_LABEL: Record<Stage, string> = {
  toCheck: 'Manager approved · to check', toPay: 'Approved for payment', waiting: 'Waiting for manager', sentBack: 'Sent back', paid: 'Paid', replaced: 'Replaced by a newer version',
};

/** What finance should look at before paying. */
export function flagsOf(f: FinanceClaim): Flag[] {
  const c = f.claim, out: Flag[] = [];
  const dups = c.lines.filter((l) => l.warning);
  for (const l of dups) out.push({ tone: 'danger', title: 'Possible duplicate', text: `${l.shop} ${gbp(l.claimedPence)}: ${l.warning!.replace(/^Possible duplicate: /, '')}.` });
  if (c.previous) out.push({ tone: 'warn', title: 'Changed after approval', text: `${c.previous.approvedBy} approved ${gbp(c.previous.totalPence)} on ${day(c.previous.approvedAt)}. This version is ${gbp(c.totalPence)} and needs approving again.` });
  if (f.status === 'approved' && !f.approverName) out.push({ tone: 'warn', title: 'Approver didn’t give a name', text: `Check who approved it${c.approverEmail ? ` (the link was for ${c.approverEmail})` : ''}.` });
  const noPhoto = c.lines.filter((l) => !l.hasPhoto && l.section !== 'mileage').length;
  const noVat = c.lines.filter((l) => l.vatNumber === null).length;
  if (noVat) out.push({ tone: 'info', title: 'No VAT number', text: `${noVat} ${noVat === 1 ? 'receipt shows' : 'receipts show'} no supplier VAT number, so the VAT can’t be reclaimed.` });
  if (noPhoto) out.push({ tone: 'info', title: 'No receipt photo', text: `${noPhoto} ${noPhoto === 1 ? 'purchase has' : 'purchases have'} no receipt photo.` });
  return out;
}
export const needsLook = (f: FinanceClaim) => stageOf(f) !== 'paid' && stageOf(f) !== 'replaced' && flagsOf(f).some((x) => x.tone !== 'info');

export function matches(f: FinanceClaim, filter: Filter): boolean {
  if (filter === 'all') return stageOf(f) !== 'replaced';
  if (filter === 'look') return needsLook(f);
  return stageOf(f) === filter;
}

/** The tiles at the top: money ready to pay, waiting, paid this month, VAT, and how many need a look. */
export function financeTotals(list: FinanceClaim[], now: Date) {
  const sum = (xs: FinanceClaim[], k: 'totalPence' | 'vatPence' = 'totalPence') => xs.reduce((a, f) => a + f.claim[k], 0);
  const of = (s: Stage) => list.filter((f) => stageOf(f) === s);
  const month = now.toISOString().slice(0, 7);
  const paidThisMonth = of('paid').filter((f) => f.paidAt!.slice(0, 7) === month);
  return {
    toCheck: { pence: sum(of('toCheck')), count: of('toCheck').length },
    toPay: { pence: sum(of('toPay')), count: of('toPay').length },
    waiting: { pence: sum(of('waiting')), count: of('waiting').length },
    paid: { pence: sum(paidThisMonth), count: paidThisMonth.length },
    vatPence: sum([...of('toCheck'), ...of('toPay'), ...of('paid')], 'vatPence'),
    look: list.filter(needsLook).length,
  };
}

/** The approval record, as finance reads it. */
export function recordLines(f: FinanceClaim): string[] {
  const c = f.claim;
  if (f.status === 'waiting') return [`Sent ${when(c.sentAt)}${c.approverEmail ? ` to ${c.approverEmail}` : ''}`, 'Not answered yet'];
  const who = f.approverName || 'the approver (no name given)';
  return [
    `${f.status === 'sentBack' ? 'Sent back' : 'Approved'} by ${who}${f.decidedAt ? ` on ${when(f.decidedAt)}` : ''}`,
    `Approval link sent ${when(c.sentAt)}${c.approverEmail ? ` to ${c.approverEmail}` : ''}`,
    ...(f.note ? [`Note: “${f.note}”`] : []),
    ...(f.financeApprovedAt ? [`Approved for payment by finance ${when(f.financeApprovedAt)}`] : []),
    ...(f.paidAt ? [`Marked paid ${when(f.paidAt)}`] : []),
  ];
}

/** One row per purchase for the month's Excel: approved and paid claims only. */
export function monthRows(list: FinanceClaim[]) {
  return list.filter((f) => stageOf(f) === 'toPay' || stageOf(f) === 'paid').flatMap((f) => f.claim.lines.map((l) => ({
    claimant: f.claim.claimant, staffId: f.claim.staffId ?? '', claim: f.claim.purpose, costCentre: f.claim.costCentre ?? '', project: f.claim.project ?? '',
    date: l.day, shop: l.shop, section: l.section, claimedPence: l.claimedPence, vatPence: l.vatPence,
    vatNumber: l.vatNumber ? showVatNumber(l.vatNumber) : l.vatNumber === null ? 'None on receipt' : '',
    approvedBy: f.approverName ?? '', approvedOn: f.decidedAt ? f.decidedAt.slice(0, 10) : '', financeOn: f.financeApprovedAt ? f.financeApprovedAt.slice(0, 10) : '', paidOn: f.paidAt ? f.paidAt.slice(0, 10) : '',
  })));
}

/** "212 of 1,000 claims used this year" and whether they're near the end of the bundle. */
export function usageText(u: Usage): { text: string; sub: string; tone: 'ok' | 'near' | 'over' } {
  const n = (x: number) => x.toLocaleString('en-GB');
  const since = new Date(u.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' });
  const tone = u.used > u.bundle ? 'over' : u.used >= u.bundle * 0.8 ? 'near' : 'ok';
  const extra = u.used > u.bundle ? ` · ${n(u.used - u.bundle)} over, charged at your bundle’s rate` : '';
  return { text: `${n(u.used)} of ${n(u.bundle)} claims used this year`, sub: `Counts claims finance approved for payment since ${since}${extra}`, tone };
}
