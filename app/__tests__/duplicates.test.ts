import { duplicatesIn, duplicateText, duplicateWarnings, isDuplicate } from '@/domain/duplicates';
import { Claim, ClaimLine } from '@/domain/work';

const line = (id: string, merchant: string, at: string, pence: number, extra = {}): ClaimLine =>
  ({ expense: { id, merchant, occurredAt: at, amountPence: pence, source: 'receipt', ...extra }, workPence: pence, personalPence: 0, workItems: [], personalCount: 0, section: 'travel' } as unknown as ClaimLine);
const claim = (key: string, name: string, lines: ClaimLine[], extra = {}): Claim => ({ key, name, lines, sentAt: null, paidAt: null, ...extra } as unknown as Claim);

const uberA = line('a', 'Uber', '2026-12-02T08:00:00Z', 5820);
const uberB = line('b', 'UBER *TRIP', '2026-12-02T19:00:00Z', 5820);
const reading = claim('trip:r', 'Client visit, Reading', [uberB], { paidAt: '2026-12-05T10:00:00Z' });
const heathrow = claim('trip:h', 'Taxi to Heathrow', [uberA]);

test('same shop, day and amount is a possible duplicate', () => {
  expect(isDuplicate(uberA, uberB)).toBe(true);
  expect(isDuplicate(uberA, line('c', 'Uber', '2026-12-03T08:00:00Z', 5820))).toBe(false);
  expect(isDuplicate(uberA, line('d', 'Uber', '2026-12-02T08:00:00Z', 5800))).toBe(false);
  expect(isDuplicate(uberA, line('e', 'Bolt', '2026-12-02T08:00:00Z', 5820))).toBe(false);
  expect(isDuplicate(uberA, uberA)).toBe(false);
});

test('mileage matches on the journey', () => {
  const m = (id: string, to: string) => line(id, 'Mileage', '2026-12-10T12:00:00Z', 2250, { source: 'mileage', mileage: { miles: 50, ratePence: 45 }, travel: { from: 'Leeds', to } });
  expect(isDuplicate(m('m1', 'York'), m('m2', 'York'))).toBe(true);
  expect(isDuplicate(m('m1', 'York'), m('m3', 'Hull'))).toBe(false);
});

test('found across claims, including paid ones, and on the same claim', () => {
  const all = [heathrow, reading];
  const d = duplicatesIn(heathrow, all);
  expect(d).toHaveLength(1);
  expect(duplicateText(d[0])).toBe('Uber £58.20 on 2 Dec is also on “Client visit, Reading” (paid 5 Dec)');
  expect(duplicateWarnings(heathrow, all)).toEqual({ a: 'Possible duplicate: also claimed on “Client visit, Reading”, already paid' });
  const twice = claim('trip:t', 'Twice', [uberA, uberB]);
  expect(duplicateText(duplicatesIn(twice, [twice])[0])).toBe('Uber £58.20 on 2 Dec is on this claim twice');
});
