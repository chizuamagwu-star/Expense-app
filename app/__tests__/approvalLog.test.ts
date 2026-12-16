import { applyStatus, claimsToCheck, handledFrom, handledRows, handledTotals, recordHandled } from '@/domain/approvalLog';
import { ApprovalClaim } from '@/domain/approval';
import { emptyState, AppState } from '@/domain/types';

const withClaim = (status: 'waiting' | 'approved' | 'sentBack', paid = false): AppState => ({
  ...emptyState(),
  claims: { 'trip:a': { approval: { id: 'x', ownerToken: 'o', sentAt: '2026-12-01T10:00:00Z', status }, ...(paid ? { paidAt: '2026-12-10T10:00:00Z' } : {}) } },
});

test('the approver’s answer is kept on the claimant’s phone, and finance paying moves it to Paid back', () => {
  let s = applyStatus(withClaim('waiting'), 'trip:a', { status: 'approved', note: 'Fine', approverName: 'Dr Lee', decidedAt: '2026-12-02T09:00:00Z' });
  expect(s.claims['trip:a'].approval).toMatchObject({ status: 'approved', note: 'Fine', approverName: 'Dr Lee', decidedAt: '2026-12-02T09:00:00Z' });
  s = applyStatus(s, 'trip:a', { status: 'approved', note: 'Fine', approverName: 'Dr Lee', decidedAt: '2026-12-02T09:00:00Z', paidAt: '2026-12-09T09:00:00Z', financeApprovedAt: '2026-12-08T09:00:00Z' });
  expect(s.claims['trip:a'].paidAt).toBe('2026-12-09T09:00:00.000Z');
  expect(s.claims['trip:a'].approval?.financeApprovedAt).toBe('2026-12-08T09:00:00Z');
  // A replaced copy on the server changes nothing.
  expect(applyStatus(s, 'trip:a', { status: 'withdrawn', note: null, approverName: null, decidedAt: null })).toBe(s);
});

test('only claims whose answer could still change are checked', () => {
  expect(claimsToCheck(withClaim('waiting'))).toEqual([{ key: 'trip:a', id: 'x', ownerToken: 'o' }]);
  expect(claimsToCheck(withClaim('approved'))).toHaveLength(1);
  expect(claimsToCheck(withClaim('approved', true))).toHaveLength(0);
  expect(claimsToCheck(withClaim('sentBack'))).toHaveLength(0);
});

test('the approver’s log keeps each answer once, newest first, and remembers their name', () => {
  const c = { claimant: 'Ms A', staffId: '0123', purpose: 'Leeds conference', payer: 'Imperial College', totalPence: 12000, vatPence: 1000, lines: [{}, {}],
    from: '2026-12-08', to: '2026-12-09', dated: true, costCentre: 'CC1', project: null } as unknown as ApprovalClaim;
  let s = recordHandled(emptyState(), handledFrom('1', c, 'approved', '', 'Dr Lee', new Date('2026-12-10T10:00:00Z')));
  s = recordHandled(s, handledFrom('2', { ...c, totalPence: 5000 }, 'sentBack', 'Add the hotel receipt', 'Dr Lee', new Date('2026-12-11T10:00:00Z')));
  s = recordHandled(s, handledFrom('2', { ...c, totalPence: 5000 }, 'approved', '', 'Dr Lee', new Date('2026-12-12T10:00:00Z')));
  expect(s.approvalsHandled!.map((h) => h.id)).toEqual(['2', '1']);
  expect(s.approverName).toBe('Dr Lee');
  expect(handledTotals(s.approvalsHandled!)).toEqual({ approved: 2, approvedPence: 17000, sentBack: 0 });
  expect(handledRows(s.approvalsHandled!)[1]).toMatchObject({ answeredOn: '2026-12-10', decision: 'Approved', claimant: 'Ms A', dates: '2026-12-08 to 2026-12-09', items: 2, costCentre: 'CC1' });
});
