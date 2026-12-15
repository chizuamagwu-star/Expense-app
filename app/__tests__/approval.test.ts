import { approvalClaim, approvalText } from '@/domain/approval';
import { addMileage, setClaimMeta } from '@/domain/claimSections';
import { claimsList, startTrip } from '@/domain/work';
import { emptyState, expense, item } from '../test-support/helpers';

const now = new Date('2026-12-09T18:00:00Z');

test('the approver sees work items only, never personal items, bank details or address', () => {
  let s = startTrip(emptyState(), 'Leeds', '2026-12-08', now, 'Imperial');
  const tripId = s.trips[0].id;
  s = { ...s, profile: { ...s.profile, claimant: { fullName: 'Ms Chizu Amagwu', staffId: '0123', studentOrVisitor: true, sortCode: '04-00-04', accountNumber: '12345678', address: '1 Exhibition Rd', dateOfBirth: '01/02/2000' } } };
  s = { ...s, expenses: [expense({ id: 't', amountPence: 3090, occurredAt: '2026-12-08T17:00:00Z', merchant: 'Tesco', isWork: true, tripId, source: 'receipt',
    items: [item('Sandwich', 340), { ...item('Marlboro cigarettes', 1250), isWork: false }, item('Notebook', 1500)] })] };
  s = addMileage(s, { tripId }, '2026-12-09', 'Leeds', 'York', 25, true, now);
  s = setClaimMeta(s, `trip:${tripId}`, { advancePence: 10000, costCentre: 'CC1' });
  const a = approvalClaim(claimsList(s, now)[0], s.profile, new Set(['t']), now);
  const text = JSON.stringify(a);
  expect(text).not.toMatch(/Marlboro|12345678|04-00-04|Exhibition|01\/02\/2000/);
  expect(a.claimant).toBe('Ms Chizu Amagwu');
  expect(a.lines[0]).toMatchObject({ shop: 'Tesco', items: ['Sandwich', 'Notebook'], claimedPence: 1840, hasPhoto: true });
  expect(a.lines[0].personalNote).toMatch(/1 personal item/);
  expect(a.lines[1]).toMatchObject({ section: 'mileage', claimedPence: 2250, detail: '50 miles at 45p, Leeds to York and back' });
  expect([a.totalPence, a.advancePence, a.owedPence, a.handBackPence]).toEqual([4090, 10000, 0, 5910]);
});

test('status line', () => {
  expect(approvalText({ status: 'waiting', approverEmail: 'boss@ic.ac.uk' })).toBe('Waiting for approval from boss@ic.ac.uk');
  expect(approvalText({ status: 'sentBack', note: 'Add the hotel receipt' })).toBe('Sent back: “Add the hotel receipt”');
  expect(approvalText({ status: 'approved' })).toBe('✓ Approved');
});
