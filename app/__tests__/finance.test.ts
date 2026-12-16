import { ApprovalClaim, ApprovalLine } from '@/domain/approval';
import { FinanceClaim, financeTotals, flagsOf, matches, monthRows, needsLook, recordLines, stageOf } from '@/domain/finance';

const line = (shop: string, pence: number, extra: Partial<ApprovalLine> = {}): ApprovalLine => ({
  day: '2026-12-02', shop, section: 'travel', detail: null, items: [], claimedPence: pence, vatPence: 0, foreign: null, personalNote: null, hasPhoto: true, ...extra,
});
const claim = (lines: ApprovalLine[], extra: Partial<ApprovalClaim> = {}): ApprovalClaim => ({
  version: 1, name: 'Trip', purpose: 'Trip', payer: null, claimant: 'Priya Shah', staffId: '0123', from: '2026-12-02', to: '2026-12-02', dated: true, lines,
  totalPence: lines.reduce((a, l) => a + l.claimedPence, 0), vatPence: lines.reduce((a, l) => a + l.vatPence, 0), advancePence: 0, owedPence: 0, handBackPence: 0,
  costCentre: 'MBA-300', project: null, abroad: false, sentAt: '2026-12-05T21:03:00Z', approverEmail: 'a.bello@school.example', ...extra,
});
const fc = (id: string, c: ApprovalClaim, extra: Partial<FinanceClaim> = {}): FinanceClaim => ({
  id, claim: c, status: 'waiting', note: null, approverName: null, createdAt: '2026-12-05T21:03:00Z', decidedAt: null, paidAt: null, events: [], photoCount: 0, ...extra,
});

const approved = { status: 'approved' as const, approverName: 'Dr Aisha Bello', decidedAt: '2026-12-08T10:41:00Z', note: 'Approved.' };
const a = fc('a', claim([line('Avanti', 9640, { vatPence: 0 }), line('Travelodge', 7200, { vatPence: 1200 })]), approved);
const b = fc('b', claim([line('Uber', 5820, { vatPence: 970, warning: 'Possible duplicate: also claimed on “Client visit, Reading”, already paid' })]), approved);
const c = fc('c', claim([line('Hawksmoor', 24800)]));
const d = fc('d', claim([line('TfL', 2880, { hasPhoto: false })]), { ...approved, paidAt: '2026-12-10T10:00:00Z' });
const e = fc('e', claim([line('Old', 100)]), { status: 'withdrawn' });
const all = [a, b, c, d, e];

test('each claim has a stage', () => {
  expect(all.map(stageOf)).toEqual(['toPay', 'toPay', 'waiting', 'paid', 'replaced']);
});

test('the tiles add up', () => {
  expect(financeTotals(all, new Date('2026-12-16T00:00:00Z'))).toEqual({
    toPay: { pence: 22660, count: 2 }, waiting: { pence: 24800, count: 1 }, paid: { pence: 2880, count: 1 }, vatPence: 2170, look: 1,
  });
});

test('flags: duplicates, changes after approval, missing name, missing photos', () => {
  expect(flagsOf(b)[0]).toEqual({ tone: 'danger', title: 'Possible duplicate', text: 'Uber £58.20: also claimed on “Client visit, Reading”, already paid.' });
  const changed = fc('x', claim([line('Taxi', 1400)], { previous: { approvedBy: 'Dr Aisha Bello', approvedAt: '2026-12-08T10:41:00Z', totalPence: 18240 } }));
  expect(flagsOf(changed)[0].text).toBe('Dr Aisha Bello approved £182.40 on 8 Dec. This version is £14.00 and needs approving again.');
  expect(flagsOf({ ...a, approverName: null })[0].title).toBe('Approver didn’t give a name');
  expect(flagsOf(d)).toEqual([{ tone: 'info', title: 'No receipt photo', text: '1 purchase has no receipt photo.' }]);
  expect(needsLook(d)).toBe(false);
  expect(all.filter((f) => matches(f, 'all')).map((f) => f.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(all.filter((f) => matches(f, 'look')).map((f) => f.id)).toEqual(['b']);
});

test('the approval record and the month’s rows', () => {
  expect(recordLines(a)).toEqual(['Approved by Dr Aisha Bello on 8 Dec 2026, 10:41', 'Approval link sent 5 Dec 2026, 21:03 to a.bello@school.example', 'Note: “Approved.”']);
  expect(recordLines(c)).toEqual(['Sent 5 Dec 2026, 21:03 to a.bello@school.example', 'Not answered yet']);
  const rows = monthRows(all);
  expect(rows).toHaveLength(4);
  expect(rows[0]).toMatchObject({ claimant: 'Priya Shah', shop: 'Avanti', claimedPence: 9640, approvedBy: 'Dr Aisha Bello', approvedOn: '2026-12-08', paidOn: '' });
  expect(rows[3]).toMatchObject({ shop: 'TfL', paidOn: '2026-12-10' });
});
