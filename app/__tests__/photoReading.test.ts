import { readingFromServer } from '@/domain/photoReading';

test('a readable receipt becomes items, shop, total and date', () => {
  const r = readingFromServer({ kind: 'receipt', reading: {
    readable: true, merchant: 'TESCO EXPRESS', total_pence: 174, date: '2026-12-06', item_name: null,
    items: [
      { name: 'Warburtons Toastie', price_pence: 145, quantity: 1 },
      { name: 'Bananas', price_pence: 40, quantity: 2 },
      { name: 'Clubcard price', price_pence: -50, quantity: 1 },
      { name: '', price_pence: 10, quantity: 1 },
    ] } });
  expect(r?.receipt).toEqual({
    merchant: 'Tesco', merchantRaw: 'TESCO EXPRESS', totalPence: 174, date: '2026-12-06',
    items: [
      { name: 'Warburtons Toastie', pricePence: 145, quantity: 1 },
      { name: 'Bananas', pricePence: 40, quantity: 2 },
      { name: 'Clubcard price', pricePence: -50, quantity: 1 },
    ] });
});
test('a till screen gives the amount', () => {
  const r = readingFromServer({ kind: 'till-screen', reading: { readable: true, merchant: null, total_pence: 2380, date: null, items: [], item_name: null } });
  expect(r).toMatchObject({ amountPence: 2380, receipt: null });
});
test('an item photo gives the product name', () => {
  const r = readingFromServer({ kind: 'item-photo', reading: { readable: true, merchant: null, total_pence: null, date: null, items: [], item_name: 'Volvic still water 6 x 1.5L' } });
  expect(r).toMatchObject({ itemName: 'Volvic still water 6 x 1.5L', amountPence: null });
});
test('nonsense and blurry photos are handled', () => {
  expect(readingFromServer(null)).toBeNull();
  expect(readingFromServer({ kind: 'selfie', reading: { readable: true } })).toBeNull();
  expect(readingFromServer({ kind: 'receipt', reading: { readable: false, items: [] } })).toMatchObject({ readable: false, receipt: null });
  const huge = readingFromServer({ kind: 'till-screen', reading: { readable: true, total_pence: 99_999_999, items: [], date: '2026-13-45' } });
  expect(huge?.amountPence).toBeNull();
});
