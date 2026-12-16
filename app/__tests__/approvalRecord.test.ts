import { approvalStamp, changedSinceSent, changeLine, claimFingerprint, isOwnApproval } from '@/domain/approvalRecord';
import { setClaimMeta } from '@/domain/claimSections';
import { claimsList, startTrip } from '@/domain/work';
import { AppState } from '@/domain/types';
import { emptyState, expense } from '../test-support/helpers';

const now = new Date('2026-12-09T18:00:00Z');
const train = expense({ id: 'train', amountPence: 9640, occurredAt: '2026-12-08T07:00:00Z', merchant: 'Avanti', category: 'Travel' });
const hotel = expense({ id: 'hotel', amountPence: 7200, occurredAt: '2026-12-08T20:00:00Z', merchant: 'Travelodge', category: 'Travel' });
const start = startTrip({ ...emptyState(), expenses: [train, hotel] }, 'Manchester fair', '2026-12-08', now);
const claimOf = (s: AppState) => claimsList(s, now).find((c) => c.name === 'Manchester fair')!;
const c0 = claimOf(start);
const sent = setClaimMeta(start, c0.key, { approval: {
  id: 'abc', ownerToken: 'tok', approverEmail: 'a.bello@school.example', sentAt: '2026-12-05T21:03:00Z', status: 'approved',
  note: 'Approved.', decidedAt: '2026-12-08T10:41:00Z', approverName: 'Dr Aisha Bello', fingerprint: claimFingerprint(c0), sentTotalPence: c0.totalPence,
} });

test('the fingerprint stays the same until something claimed changes', () => {
  expect(c0.totalPence).toBe(16840);
  expect(claimFingerprint(claimOf(sent))).toBe(claimFingerprint(c0));
  expect(changedSinceSent(claimOf(sent))).toBe(false);
  const taxi = expense({ id: 'taxi', amountPence: 1400, occurredAt: '2026-12-08T22:00:00Z', merchant: 'Street Cars', category: 'Travel' });
  const added = claimOf({ ...sent, expenses: [...sent.expenses, { ...taxi, isWork: true, tripId: sent.expenses[0].tripId }] });
  expect(changedSinceSent(added)).toBe(true);
  expect(changeLine(added)).toBe('Changed after approval: approved £168.40, now £182.40');
  const advance = claimOf(setClaimMeta(sent, c0.key, { advancePence: 5000 }));
  expect(changedSinceSent(advance)).toBe(true);
  expect(changeLine(advance)).toBe('Changed after approval');
});

test('the approval stamp says who, when, where the link went and their note', () => {
  const stamp = approvalStamp(claimOf(sent))!;
  expect(stamp.lines).toEqual([
    'Approved by Dr Aisha Bello on 8 Dec 2026, 10:41',
    'Approval link sent 5 Dec 2026 to a.bello@school.example',
    'Note: “Approved.”',
  ]);
  expect(stamp.changed).toBeNull();
  const waiting = claimOf(setClaimMeta(sent, c0.key, { approval: { ...claimOf(sent).meta.approval!, status: 'waiting', decidedAt: undefined } }));
  expect(approvalStamp(waiting)).toBeNull();
  // An old link with no name or fingerprint still stamps, and never claims a change.
  const old = claimOf(setClaimMeta(sent, c0.key, { approval: { id: 'x', ownerToken: 't', sentAt: '2026-12-05T21:03:00Z', status: 'approved', decidedAt: '2026-12-08T10:41:00Z' } }));
  expect(approvalStamp(old)!.lines).toEqual(['Approved by the approver on 8 Dec 2026, 10:41', 'Approval link sent 5 Dec 2026']);
  expect(changedSinceSent(old)).toBe(false);
});

test('a phone that made the link is the claimant’s own', () => {
  expect(isOwnApproval(sent.claims, 'abc')).toBe(true);
  expect(isOwnApproval(sent.claims, 'other')).toBe(false);
});

test('the E1 form’s authoriser box gets the approver, the date and the record', () => {
  const { e1Pages } = jest.requireActual('@/domain/e1');
  const page = e1Pages(claimOf(sent), sent.profile)[0];
  expect(page.D62).toBe('Dr Aisha Bello');
  expect(page.F61).toBe('08/12/26');
  expect(page.C63).toBe('Approved by Dr Aisha Bello on 8 Dec 2026, 10:41');
  expect(e1Pages(c0, start.profile)[0].D62).toBeUndefined();
});
