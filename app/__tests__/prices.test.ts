import { productsFromSearch, sharedPriceIsShowable, suggestFromHistory } from '@/domain/prices';
import { expense, item } from '../test-support/helpers';

const ex = [
  expense({ amountPence: 0, occurredAt: '2026-11-01T12:00:00Z', merchant: 'Lidl', items: [{ ...item('Oat milk', 140), normalisedName: 'oat milk' }] }),
  expense({ amountPence: 0, occurredAt: '2026-11-20T12:00:00Z', merchant: 'Lidl', items: [{ ...item('Oat milk', 150), normalisedName: 'oat milk' }] }),
  expense({ amountPence: 0, occurredAt: '2026-11-21T12:00:00Z', merchant: 'Waitrose', items: [{ ...item('Oat milk', 210), normalisedName: 'oat milk' }] }),
];

test('suggests your last price at that shop', () => {
  expect(suggestFromHistory(ex, 'Oat Milk 1L', 'Lidl')).toMatchObject({ pricePence: 150, basis: 'yourLastPurchase', reports: 2 });
});
test('otherwise your usual price anywhere', () => {
  expect(suggestFromHistory(ex, 'oat milk', 'Aldi')).toMatchObject({ pricePence: 150, basis: 'yourUsualPrice', reports: 3 });
  expect(suggestFromHistory(ex, 'caviar', null)).toBeNull();
});
test('shared prices need 3 people in 30 days', () => {
  const now = new Date('2026-12-06');
  expect(sharedPriceIsShowable(2, now, now)).toBe(false);
  expect(sharedPriceIsShowable(3, new Date('2026-11-10'), now)).toBe(true);
  expect(sharedPriceIsShowable(5, new Date('2026-10-01'), now)).toBe(false);
});

test('shared price search rows become products with shops cheapest first', () => {
  expect(productsFromSearch([
    { item_key: 'fox crunch creams|200g', item_name: "Fox's Crunch Creams 200g", chain: 'Tesco', reports: 4, usual_pence: 125 },
    { item_key: 'fox crunch creams|200g', item_name: "Fox's Crunch Creams 200g", chain: 'Asda', reports: 3, usual_pence: 120 },
    { item_key: 'x', item_name: 'Too few', chain: 'Aldi', reports: 2, usual_pence: 100 },
    { nonsense: true },
  ])).toEqual([{ itemKey: 'fox crunch creams|200g', itemName: "Fox's Crunch Creams 200g", shops: [
    { chain: 'Asda', reports: 3, usualPence: 120 }, { chain: 'Tesco', reports: 4, usualPence: 125 }] }]);
  expect(productsFromSearch(null)).toEqual([]);
});
