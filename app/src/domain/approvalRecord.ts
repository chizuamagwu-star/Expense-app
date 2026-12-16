// The approval record: what the approver said, stamped on every export, and whether the claim has changed
// since it was sent. The claim the approver saw is kept on the server as it was; this compares the claim on
// the phone now with a fingerprint taken when the link was made.
import { format, money } from './money';
import { ClaimMeta } from './types';
import { Claim, claimVat } from './work';

const gbp = (p: number) => format(money(p));

/** A short, stable summary of what is being claimed: each purchase, its amount, VAT and section, and the advance. */
export function claimFingerprint(c: Claim): string {
  const parts = c.lines
    .map((l) => `${l.expense.id}:${l.workPence}:${claimVat(l)}:${l.section}`)
    .sort()
    .concat(`adv:${c.meta.advancePence ?? 0}`)
    .join('|');
  let h = 5381;
  for (let i = 0; i < parts.length; i++) h = ((h * 33) ^ parts.charCodeAt(i)) >>> 0;
  return `${c.lines.length}-${c.totalPence}-${h.toString(36)}`;
}

type Approval = NonNullable<ClaimMeta['approval']>;

/** true when the claim on this phone is no longer the one the approver was sent. Unknown for links made before fingerprints. */
export function changedSinceSent(c: Claim): boolean {
  const a = c.meta.approval;
  return !!a?.fingerprint && a.fingerprint !== claimFingerprint(c);
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
const whenDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' });

export const approverLabel = (a: Pick<Approval, 'approverName' | 'approverEmail'>) => a.approverName || a.approverEmail || 'the approver';

/** "Changed after approval: approved £182.40, now £196.40", or null. */
export function changeLine(c: Claim): string | null {
  const a = c.meta.approval;
  if (!a || !changedSinceSent(c)) return null;
  const was = a.sentTotalPence;
  const amounts = was !== undefined && was !== c.totalPence ? `: ${a.status === 'approved' ? 'approved' : 'sent at'} ${gbp(was)}, now ${gbp(c.totalPence)}` : '';
  return `${a.status === 'approved' ? 'Changed after approval' : 'Changed since it was sent'}${amounts}`;
}

/**
 * The approval stamp for the PDF, Excel and E1 form. Only for an approved claim; says so plainly when the claim
 * was changed afterwards, so finance can see it.
 */
export function approvalStamp(c: Claim): { lines: string[]; changed: string | null; name: string; date: string } | null {
  const a = c.meta.approval;
  if (!a || a.status !== 'approved' || !a.decidedAt) return null;
  const lines = [
    `Approved by ${approverLabel(a)} on ${when(a.decidedAt)}`,
    `Approval link sent ${whenDay(a.sentAt)}${a.approverEmail ? ` to ${a.approverEmail}` : ''}`,
  ];
  if (a.note) lines.push(`Note: “${a.note}”`);
  if (a.financeApprovedAt) lines.push(`Approved for payment by finance on ${when(a.financeApprovedAt)}`);
  return { lines, changed: changeLine(c), name: approverLabel(a), date: a.decidedAt };
}

/** Is this approval link one this phone made? Then it's the claimant's own claim, and they can't approve it. */
export function isOwnApproval(claims: Record<string, ClaimMeta>, id: string): boolean {
  return Object.values(claims).some((m) => m.approval?.id === id);
}
