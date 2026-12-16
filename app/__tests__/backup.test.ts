import { backupFileName, backupSummary, readMove } from '@/domain/move';
import { emptyState } from '@/domain/types';

test('a backup file is read back with everything in it, and anything else is refused', () => {
  const s = { ...emptyState(), trips: [{ id: 't', name: 'Leeds', from: '2026-12-08', to: null }], approvalsHandled: [], lastBackupAt: '2026-12-16T02:00:00Z' } as unknown as ReturnType<typeof emptyState>;
  const back = readMove({ kind: 'expense-app-backup', version: 1, state: JSON.stringify(s), photos: { e1: ['data:image/jpeg;base64,AA'] }, at: '2026-12-16T02:00:00Z' });
  expect(back?.state.trips).toHaveLength(1);
  expect(back?.photos.e1).toHaveLength(1);
  expect(backupSummary(back!.state)).toEqual({ purchases: 0, claims: 1, approvals: 0 });
  expect(readMove({ kind: 'something-else', state: '{}' })).toBeNull();
  expect(readMove(null)).toBeNull();
  expect(backupFileName(new Date('2026-12-16T10:00:00Z'))).toBe('Expense app backup 2026-12-16.json');
});
