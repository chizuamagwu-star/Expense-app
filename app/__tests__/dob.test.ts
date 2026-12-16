import { birthYears, daysIn, readDob, writeDob } from '@/domain/dob';

test('reads and writes DD/MM/YYYY', () => {
  expect(readDob('07/03/1998')).toEqual({ day: 7, month: 3, year: 1998 });
  expect(readDob('7-3-1998')).toEqual({ day: 7, month: 3, year: 1998 });
  expect(readDob('')).toEqual({});
  expect(writeDob({ day: 7, month: 3, year: 1998 })).toBe('07/03/1998');
  expect(writeDob({ day: 7, month: 3 })).toBe('');
});

test('a short month pulls the day back', () => {
  expect(daysIn(2, 2000)).toBe(29);
  expect(daysIn(2, 2001)).toBe(28);
  expect(writeDob({ day: 31, month: 2, year: 2001 })).toBe('28/02/2001');
});

test('years go newest first', () => {
  const ys = birthYears(new Date(2026, 11, 15));
  expect(ys[0]).toBe(2011);
  expect(ys[ys.length - 1]).toBe(1930);
});
