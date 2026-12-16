// Imperial College's E1 expense claim form, filled in from a claim. Pure: gives the value for each cell; the
// website writes them into Imperial's own Excel file (services/e1File). Long claims go over several forms.
import { poundsPerMile } from './mileage';
import { merchantName } from './breakdown';
import { expenseTypeOf, foreignLabel, formDay, guessMode } from './claimSections';
import { approvalStamp } from './approvalRecord';
import { Profile } from './types';
import { Claim, ClaimLine } from './work';

export type Cell = string | number | boolean;
export type E1Page = Record<string, Cell>;

/** The rows each section has on one form. */
export const E1_ROWS = { travel: [13, 18], mileage: [24, 26], entertainment: [32, 35], other: [41, 47] } as const;
const capacity = (k: keyof typeof E1_ROWS) => E1_ROWS[k][1] - E1_ROWS[k][0] + 1;
const proper = (s: string) => s.toLowerCase().replace(/(^|[\s/(])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
const pounds = (p: number) => Math.round(p) / 100;

function description(l: ClaimLine): string {
  const what = l.workItems.map((i) => i.product ?? i.name).join(', ');
  return [merchantName(l.expense), what].filter(Boolean).join(': ').slice(0, 120);
}

/** Every cell to fill, one page per E1 form (more than one only when a section has more lines than the form). */
export function e1Pages(c: Claim, profile: Profile): E1Page[] {
  const by = { travel: [] as ClaimLine[], mileage: [] as ClaimLine[], entertainment: [] as ClaimLine[], other: [] as ClaimLine[] };
  for (const l of c.lines) by[l.section].push(l);
  const count = Math.max(1, ...(Object.keys(by) as (keyof typeof by)[]).map((k) => Math.ceil(by[k].length / capacity(k))));
  const who = profile.claimant ?? {};
  const abroad = !!c.meta.abroad;
  const pages: E1Page[] = [];
  for (let p = 0; p < count; p++) {
    const cells: E1Page = {};
    const name = who.fullName || profile.name || '';
    if (name) { cells.D3 = name; cells.J63 = name; }
    if (who.staffId) cells.D4 = who.staffId;
    cells.C6 = `${c.meta.purpose || c.name}${c.payer ? ` (${c.payer})` : ''}${count > 1 ? `. Form ${p + 1} of ${count}` : ''}`;
    if (who.studentOrVisitor) {
      if (who.dateOfBirth) cells.I5 = who.dateOfBirth;
      const addr = (who.address ?? '').split(/\n|,\s*/).map((x) => x.trim()).filter(Boolean);
      if (addr.length) { cells.G7 = addr[0]; if (addr[1]) cells.G8 = addr[1]; if (addr.length > 2) cells.G9 = addr.slice(2).join(', '); }
      if (who.postcode) cells.J10 = who.postcode;
      if (who.bankName) cells.M5 = who.bankName;
      if (who.bankBranch) cells.M6 = who.bankBranch;
      if (who.sortCode) cells.M7 = who.sortCode;
      if (who.accountNumber) cells.M9 = who.accountNumber;
    }
    const slice = (k: keyof typeof by) => by[k].slice(p * capacity(k), (p + 1) * capacity(k));
    slice('travel').forEach((l, i) => {
      const r = E1_ROWS.travel[0] + i, e = l.expense;
      cells[`C${r}`] = formDay(e.occurredAt);
      cells[`D${r}`] = proper(e.travel?.mode ?? guessMode(e));
      if (e.travel?.returnTrip) cells[`E${r}`] = 'Yes';
      cells[`F${r}`] = e.travel?.from || merchantName(e);
      if (e.travel?.to) cells[`G${r}`] = e.travel.to;
      if (e.foreign) cells[`I${r}`] = foreignLabel(e.foreign);
      cells[`J${r}`] = pounds(l.workPence);
      cells[`K${r}`] = abroad;
    });
    slice('mileage').forEach((l, i) => {
      const r = E1_ROWS.mileage[0] + i, e = l.expense;
      cells[`C${r}`] = formDay(e.occurredAt);
      cells[`D${r}`] = e.mileage?.miles ?? Math.round(l.workPence / 45);
      if (e.mileage) cells[`I${r}`] = poundsPerMile(e.mileage, l.workPence);
      if (e.travel?.returnTrip) cells[`E${r}`] = 'Yes';
      if (e.travel?.from) cells[`F${r}`] = e.travel.from;
      if (e.travel?.to) cells[`G${r}`] = e.travel.to;
      cells[`K${r}`] = abroad;
    });
    slice('entertainment').forEach((l, i) => {
      const r = E1_ROWS.entertainment[0] + i, e = l.expense;
      cells[`C${r}`] = formDay(e.occurredAt);
      cells[`D${r}`] = e.guests?.name || '';
      cells[`E${r}`] = [e.guests?.organisation, merchantName(e)].filter(Boolean).join(', at ');
      if (e.guests?.count) cells[`G${r}`] = e.guests.count;
      if (e.foreign) cells[`I${r}`] = foreignLabel(e.foreign);
      cells[`J${r}`] = pounds(l.workPence);
      cells[`K${r}`] = e.guests?.nonStaff ?? true;
    });
    slice('other').forEach((l, i) => {
      const r = E1_ROWS.other[0] + i, e = l.expense;
      cells[`C${r}`] = formDay(e.occurredAt);
      cells[`D${r}`] = proper(expenseTypeOf(e));
      cells[`E${r}`] = description(l);
      if (e.foreign) cells[`I${r}`] = foreignLabel(e.foreign);
      cells[`J${r}`] = pounds(l.workPence);
      cells[`K${r}`] = abroad;
    });
    for (const r of [20, 28, 37, 49]) {
      cells[`E${r}`] = c.meta.costCentre ?? '';
      cells[`J${r}`] = c.meta.project ?? '';
    }
    if (p === 0 && c.meta.advancePence) cells.J52 = pounds(c.meta.advancePence);
    // The authoriser's box: name, date, and the approval record in place of a stamp.
    const stamp = approvalStamp(c);
    if (stamp) {
      cells.D62 = stamp.name;
      cells.F61 = formDay(stamp.date);
      cells.C63 = [stamp.lines[0], stamp.changed].filter(Boolean).join('. ');
    }
    pages.push(cells);
  }
  return pages;
}
