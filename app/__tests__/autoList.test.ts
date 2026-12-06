import { addListItem, estimateList, itemPrice, setPlannedPrice, groceryHistory, groceryLines, priceInfo, putBack, removedItems, removeFromList, setQuantity, shopsIn, suggestions, syncAutoList, togglePin } from '@/domain/autoList';
import { listFor } from '@/domain/grocery';
import { monthKey } from '@/domain/month';
import { receiptExpense } from '@/domain/manualEntry';
import { emptyState } from '../test-support/helpers';

const l = (name: string, pricePence: number, quantity = 1, product?: string) => ({ name, pricePence, quantity, ...(product ? { product } : {}) });
const shop = (merchant: string, day: string, items: ReturnType<typeof l>[]) =>
  receiptExpense({ merchant, merchantRaw: merchant.toUpperCase(), totalPence: null, date: day, items }, new Date(`${day}T11:00:00Z`));

const sainsburys = shop('Sainsbury’s', '2026-12-06', [
  l('SNS SEMI SKIM MILK', 330, 2, 'Sainsbury’s semi skimmed milk 2 pints'), l('HOVIS WHITE', 140, 1, 'Hovis white bread 800g'),
  l('FAIRY LIQUID', 150, 1, 'Fairy washing up liquid 433ml'), l('NECTAR PRICE', -20), l('CARRIER BAG', 10), l('PHONE CHARGER', 800),
]);
const now = new Date('2026-12-06T20:00:00Z');

test('a first receipt fills the list straight away, food first, household after', () => {
  expect(suggestions([sainsburys], now)).toEqual([
    { key: expect.any(String), name: 'Hovis white bread 800g', quantity: 1, section: 'food' },
    { key: expect.any(String), name: 'Sainsbury’s semi skimmed milk 2 pints', quantity: 2, section: 'food' },
    { key: expect.any(String), name: 'Fairy washing up liquid 433ml', quantity: 1, section: 'household' },
  ]);
});

test('after 4 weeks, one-off buys drop off and regular ones stay', () => {
  const old = shop('Tesco', '2026-10-01', [l('Rice', 200)]);
  const w1 = shop('Tesco', '2026-11-20', [l('Milk', 145), l('Birthday cake', 900)]);
  const w2 = shop('Tesco', '2026-12-02', [l('Milk', 145)]);
  expect(suggestions([old, w1, w2], now).map((s) => [s.name, s.quantity])).toEqual([['Milk', 2]]);
});

test('the list builds itself and keeps the user’s changes', () => {
  let s = syncAutoList({ ...emptyState(), expenses: [sainsburys] }, now);
  const dec = { year: 2026, month: 12 };
  expect(listFor(s.groceries, dec)).toHaveLength(3);
  expect(syncAutoList(s, now)).toBe(s); // nothing new, nothing changes
  const bread = listFor(s.groceries, dec).find((g) => g.name.startsWith('Hovis'))!;
  s = setQuantity(s, bread.id, 3);
  s = syncAutoList(s, now);
  expect(listFor(s.groceries, dec).find((g) => g.id === bread.id)?.quantity).toBe(3);
  s = syncAutoList(removeFromList(s, bread.id), now);
  expect(listFor(s.groceries, dec).some((g) => g.name.startsWith('Hovis'))).toBe(false); // stays removed
  expect(removedItems(s, dec, groceryLines(s.expenses))).toEqual([{ key: bread.normalisedName, name: bread.name }]);
  s = syncAutoList(putBack(s, dec, bread.normalisedName), now);
  expect(listFor(s.groceries, dec).some((g) => g.name.startsWith('Hovis'))).toBe(true);
});

test('pinned items go on every month', () => {
  let s = syncAutoList({ ...emptyState(), expenses: [sainsburys] }, now);
  const milk = listFor(s.groceries, { year: 2026, month: 12 }).find((g) => g.name.includes('milk'))!;
  s = togglePin(s, milk);
  const jan = syncAutoList({ ...s, expenses: [] }, new Date('2027-01-03T10:00:00Z'));
  expect(listFor(jan.groceries, { year: 2027, month: 1 }).map((g) => g.name)).toEqual([milk.name]);
  expect(togglePin(s, milk).groceries.filter((g) => g.isStaple)).toHaveLength(0);
});

test('prices, estimate and history', () => {
  const lidl = shop('Lidl', '2026-12-03', [l('Milk 2pt', 125, 1, 'Sainsbury’s semi skimmed milk 2 pints')]);
  const lines = groceryLines([sainsburys, lidl]);
  const key = lines.find((x) => x.shop === 'Lidl')!.key;
  expect(priceInfo(lines, key)).toEqual({ usualPence: 145, cheapestPence: 125, cheapestShop: 'Lidl', times: 2 });
  const s = syncAutoList({ ...emptyState(), expenses: [sainsburys, lidl] }, now);
  const list = listFor(s.groceries, { year: 2026, month: 12 });
  expect(estimateList(list, lines)).toEqual({ pence: 3 * 145 + 140 + 150, unpriced: 0 });
  expect(groceryHistory(lines, { shop: 'Lidl' })).toHaveLength(1);
  expect(groceryHistory(lines, { text: 'bread' }).map((x) => x.name)).toEqual(['Hovis white bread 800g']);
  expect(groceryHistory(lines, { month: { year: 2026, month: 11 } })).toEqual([]);
  expect(shopsIn(lines)).toEqual([lines[0].shop, 'Lidl']);
});

test('add form: quantity and price go into the estimated budget; ticking takes them out', () => {
  const dec = { year: 2026, month: 12 };
  let s = addListItem(emptyState(), { name: 'Oat milk 1L', quantity: 2, pence: 145, shop: 'Lidl' }, dec, now);
  const oat = listFor(s.groceries, dec)[0];
  expect(oat).toMatchObject({ name: 'Oat milk 1L', quantity: 2, plannedPence: 145, plannedShop: 'Lidl' });
  expect(estimateList(listFor(s.groceries, dec), [])).toEqual({ pence: 290, unpriced: 0 });
  s = addListItem(s, { name: 'Chin chin 140g', quantity: 1, pence: null, shop: null }, dec, now);
  expect(estimateList(listFor(s.groceries, dec), [])).toEqual({ pence: 290, unpriced: 1 });
  s = setPlannedPrice(s, oat.id, 180, 'Tesco');
  expect(itemPrice(listFor(s.groceries, dec)[0], [])).toEqual({ pence: 180, shop: 'Tesco', from: 'planned' });
  s = setPlannedPrice(s, oat.id, null, null);
  expect(itemPrice(listFor(s.groceries, dec)[0], [])).toBeNull();
  // adding something you removed earlier puts it back
  const chin = listFor(s.groceries, dec)[1];
  s = addListItem(removeFromList(s, chin.id), { name: 'chin chin 140g', quantity: 3, pence: null, shop: null }, dec, now);
  expect(listFor(s.groceries, dec).find((g) => g.normalisedName === chin.normalisedName)?.quantity).toBe(3);
  expect(s.groceryRemoved[monthKey(dec)] ?? []).not.toContain(chin.normalisedName);
});
