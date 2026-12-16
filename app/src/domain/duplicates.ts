// Duplicate checks: the same purchase claimed twice, on one claim or across claims (including claims already
// paid). A match is the same day, the same amount claimed and the same shop, or for mileage the same journey.
import { merchantName } from './breakdown';
import { format, money } from './money';
import { dayKey } from './month';
import { Claim, ClaimLine } from './work';

export type Duplicate = { line: ClaimLine; other: ClaimLine; otherClaim: Claim; sameClaim: boolean };

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1 && w !== 'the' && w !== 'ltd');
function sameShop(a: ClaimLine, b: ClaimLine): boolean {
  const x = words(merchantName(a.expense)), y = words(merchantName(b.expense));
  if (!x.length || !y.length) return false;
  return x[0] === y[0] || x.join(' ').includes(y.join(' ')) || y.join(' ').includes(x.join(' '));
}
function sameJourney(a: ClaimLine, b: ClaimLine): boolean {
  const t = (l: ClaimLine) => `${l.expense.travel?.from ?? ''}>${l.expense.travel?.to ?? ''}`.toLowerCase();
  return t(a) === t(b);
}
const isMileage = (l: ClaimLine) => l.expense.source === 'mileage' || !!l.expense.mileage;

export function isDuplicate(a: ClaimLine, b: ClaimLine): boolean {
  if (a.expense.id === b.expense.id) return false;
  if (dayKey(new Date(a.expense.occurredAt)) !== dayKey(new Date(b.expense.occurredAt))) return false;
  if (isMileage(a) !== isMileage(b)) return false;
  if (isMileage(a)) return sameJourney(a, b);
  return a.workPence > 0 && a.workPence === b.workPence && sameShop(a, b);
}

/** Every purchase on this claim that looks like one already on this claim or another. */
export function duplicatesIn(c: Claim, all: Claim[]): Duplicate[] {
  const out: Duplicate[] = [];
  for (const line of c.lines) {
    for (const oc of all) {
      const other = oc.lines.find((o) => isDuplicate(line, o));
      if (other) { out.push({ line, other, otherClaim: oc, sameClaim: oc.key === c.key }); break; }
    }
  }
  return out;
}

const shortDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });

/** "Uber £23.50 on 8 Dec is on this claim twice" / "… is also on “Leeds conference” (paid 5 Dec)". */
export function duplicateText(d: Duplicate): string {
  const what = `${merchantName(d.line.expense)} ${format(money(d.line.workPence))} on ${shortDay(d.line.expense.occurredAt)}`;
  if (d.sameClaim) return `${what} is on this claim twice`;
  const status = d.otherClaim.paidAt ? ` (paid ${shortDay(d.otherClaim.paidAt)})` : d.otherClaim.sentAt ? ` (sent ${shortDay(d.otherClaim.sentAt)})` : '';
  return `${what} is also on “${d.otherClaim.name}”${status}`;
}

/** For the approver and finance: a warning per purchase id. */
export function duplicateWarnings(c: Claim, all: Claim[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of duplicatesIn(c, all)) out[d.line.expense.id] = `Possible duplicate: ${d.sameClaim ? 'the same purchase is on this claim twice' : `also claimed on “${d.otherClaim.name}”${d.otherClaim.paidAt ? ', already paid' : ''}`}`;
  return out;
}
