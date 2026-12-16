import { FoldableLine, foldLines, lineKindOf } from '@/domain/receiptLines';

const l = (name: string, pricePence: number): FoldableLine => ({ name, pricePence });
const sum = (items: { pricePence: number }[]) => items.reduce((t, i) => t + i.pricePence, 0);

test('a discount joins the item above it; the total stays the same', () => {
  const lines = [l('Peri Peri Drumsticks', 753), l('Discount', -75), l('Library Extra Yellow R', 178), l('Discount', -18), l('Gate Still Water', 139), l('Discount', -14)];
  const { items, adjustments } = foldLines(lines);
  expect(items.map((i) => [i.name, i.pricePence, i.offPence, i.shelfPence])).toEqual([
    ['Peri Peri Drumsticks', 678, 75, 753], ['Library Extra Yellow R', 160, 18, 178], ['Gate Still Water', 125, 14, 139],
  ]);
  expect(adjustments).toEqual([]);
  expect(sum(items)).toBe(963);
});

test('loyalty prices and multibuys count as money off the item', () => {
  expect(lineKindOf('Clubcard Price', -50)).toBe('discount');
  expect(lineKindOf('Nectar Price Saving', -30)).toBe('discount');
  expect(lineKindOf('Meal Deal Saving', -150)).toBe('discount');
});

test('a whole-bill discount and a service charge are shared across items by price', () => {
  const { items, adjustments } = foldLines([l('Burger', 1200), l('Fries', 400), l('Student discount 10%', -160), l('Service charge 12.5%', 180)]);
  expect(adjustments).toEqual([{ name: 'Student discount 10%', pence: -160 }, { name: 'Service charge 12.5%', pence: 180 }]);
  expect(items.map((i) => [i.name, i.pricePence, i.shelfPence])).toEqual([['Burger', 1215, 1200], ['Fries', 405, 400]]);
  expect(sum(items)).toBe(1620);
});

test('the reader\'s own labels win, refunds stay as items, bags are charges', () => {
  expect(lineKindOf('Carrier bag', 10)).toBe('charge');
  expect(lineKindOf('Refund milk', -145)).toBe('refund');
  expect(lineKindOf('Something', -100, 'billDiscount')).toBe('billDiscount');
  const { items } = foldLines([l('Bread', 120), l('Bag', 10), l('Refund milk', -145)]);
  expect(items.map((i) => [i.name, i.pricePence])).toEqual([['Bread', 130], ['Refund milk', -145]]);
});

test('a discount with nothing above it is shared across the bill; pennies never go missing', () => {
  const { items } = foldLines([l('Discount', -10), l('A', 100), l('B', 100), l('C', 100)]);
  expect(sum(items)).toBe(290);
});
