// Approve by link: what goes to the server so an approver can see the claim in a browser. Work items only:
// personal items are counted, never named, and bank details, date of birth and address never go.
import { merchantName } from './breakdown';
import { foreignLabel, guessMode, SECTIONS, TRAVEL_MODES } from './claimSections';
import { dayKey } from './month';
import { mileageRateText } from './mileage';
import { ClaimSection, Profile } from './types';
import { Claim, claimVat, claimVatTotal } from './work';

export type ApprovalLine = {
  day: string; shop: string; section: ClaimSection; detail: string | null; items: string[];
  claimedPence: number; vatPence: number; foreign: string | null; personalNote: string | null; hasPhoto: boolean;
  /** e.g. a possible duplicate. Not in links made before it existed. */
  warning?: string | null;
  /** The shop's VAT number from the receipt; null = the receipt shows none; missing = not known. */
  vatNumber?: string | null;
};
export type ApprovalClaim = {
  version: 1; name: string; purpose: string; payer: string | null; claimant: string; staffId: string | null;
  from: string; to: string; dated: boolean; lines: ApprovalLine[]; totalPence: number; vatPence: number;
  advancePence: number; owedPence: number; handBackPence: number; costCentre: string | null; project: string | null; abroad: boolean; sentAt: string;
  /** Where the approval link was meant to go (the claimant typed it), for the approval record. */
  approverEmail?: string | null;
  /** Sent again after a change: what was approved before. */
  previous?: { approvedBy: string; approvedAt: string; totalPence: number } | null;
  /** Filled in by the server: which line each photo belongs to. */
  photoLines?: number[];
};

function detail(c: Claim['lines'][number]): string | null {
  const e = c.expense;
  if (c.section === 'mileage') return `${e.mileage ? mileageRateText(e.mileage) : '? miles'}${e.travel?.from ? `, ${e.travel.from} to ${e.travel?.to ?? '?'}` : ''}${e.travel?.returnTrip ? ' and back' : ''}`;
  if (c.section === 'travel') {
    const mode = TRAVEL_MODES.find((m) => m.key === (e.travel?.mode ?? guessMode(e)))?.label ?? null;
    return [mode, e.travel?.from || e.travel?.to ? `${e.travel?.from ?? '?'} to ${e.travel?.to ?? '?'}` : null, e.travel?.returnTrip ? 'return' : null].filter(Boolean).join(', ') || null;
  }
  if (c.section === 'entertainment' && e.guests) return `With ${e.guests.name || 'guests'}${e.guests.organisation ? ` (${e.guests.organisation})` : ''}, ${e.guests.count} people${e.guests.nonStaff ? ', including people from outside' : ''}`;
  return null;
}

export function approvalClaim(c: Claim, profile: Profile, photoIds: Set<string>, now: Date, warnings: Record<string, string> = {}, extra: Pick<ApprovalClaim, 'approverEmail' | 'previous'> = {}): ApprovalClaim {
  return {
    version: 1, name: c.name, purpose: c.meta.purpose || c.name, payer: c.payer,
    claimant: profile.claimant?.fullName || profile.name || '', staffId: profile.claimant?.staffId || null,
    from: c.from, to: c.to, dated: c.dated,
    lines: c.lines.map((l) => ({
      day: dayKey(new Date(l.expense.occurredAt)), shop: merchantName(l.expense), section: l.section, detail: detail(l),
      items: l.workItems.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ''}${i.product ?? i.name}`),
      claimedPence: l.workPence, vatPence: claimVat(l), foreign: l.expense.foreign ? foreignLabel(l.expense.foreign) : null,
      personalNote: l.personalCount ? `${l.personalCount} personal ${l.personalCount === 1 ? 'item' : 'items'} on this receipt, paid by the claimant and not claimed` : null,
      hasPhoto: photoIds.has(l.expense.id), warning: warnings[l.expense.id] ?? null,
      ...(l.expense.source === 'receipt' && l.expense.vatNumber !== undefined ? { vatNumber: l.expense.vatNumber } : {}),
    })),
    totalPence: c.totalPence, vatPence: claimVatTotal(c), advancePence: c.meta.advancePence ?? 0, owedPence: c.owedPence, handBackPence: c.handBackPence,
    costCentre: c.meta.costCentre || null, project: c.meta.project || null, abroad: !!c.meta.abroad, sentAt: now.toISOString(),
    approverEmail: extra.approverEmail || null, previous: extra.previous ?? null,
  };
}

export const sectionLabel = (s: ClaimSection) => SECTIONS.find((x) => x.key === s)!;

export type ApprovalStatus = 'waiting' | 'approved' | 'sentBack';
/** The claim's approval line, for the claim page. */
export function approvalText(a: { status: ApprovalStatus; approverEmail?: string; approverName?: string; note?: string }): string {
  if (a.status === 'approved') return `✓ Approved${a.approverName ? ` by ${a.approverName}` : ''}`;
  if (a.status === 'sentBack') return `Sent back${a.approverName ? ` by ${a.approverName}` : ''}${a.note ? `: “${a.note}”` : ''}`;
  return `Waiting for approval${a.approverEmail ? ` from ${a.approverEmail}` : ''}`;
}
