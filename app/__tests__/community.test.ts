import { cityAveragesFromServer, compareWithCity } from '@/domain/benchmark';
import { receiptExpense } from '@/domain/manualEntry';
import { readingFromServer } from '@/domain/photoReading';
import { cheaperElsewhere, productKey, recentProducts } from '@/domain/prices';
import { sharedPrices, weekStart } from '@/domain/sharing';
import { emptyState } from '../test-support/helpers';

const at = new Date('2026-12-06T12:00:00Z');
const onboarded = (share = true) => ({ ...emptyState(), profile: { studentType: 'international' as const, city: 'London', shareTotals: share, onboardedAt: at.toISOString() } });
const tescoShop = () => receiptExpense({ merchant: 'Tesco', merchantRaw: 'TESCO EXPRESS', totalPence: 640, date: '2026-12-05', items: [
  { name: 'VOLVIC 1.5L', pricePence: 220, quantity: 2, product: 'Volvic still water 1.5 Litre' },
  { name: 'BANANAS LOOSE', pricePence: 200, quantity: 1 },
  { name: 'CLUBCARD PRICE', pricePence: -20, quantity: 1 },
] }, new Date('2026-12-05T10:00:00Z'));

describe('product keys', () => {
  it('writes sizes one way so shops can be compared', () => {
    expect(productKey('Volvic still water 1.5 Litre')).toBe('volvic still water 1.5l');
    expect(productKey('VOLVIC Still Water 1.5L')).toBe('volvic still water 1.5l');
    expect(productKey('Coca-Cola 6 x 330 ml')).toBe('coca cola 6x330ml');
    expect(productKey('Hovis bread 800 g')).toBe('hovis bread 800g');
  });
  it('keeps different sizes apart', () => {
    expect(productKey('Volvic 500ml')).not.toBe(productKey('Volvic 1.5L'));
  });
  it('keeps the photo reader’s standard name on receipt lines', () => {
    const r = readingFromServer({ kind: 'receipt', reading: { readable: true, merchant: 'TESCO', total_pence: 110, date: null, item_name: null,
      items: [{ name: 'VOLVIC 1.5L', price_pence: 110, quantity: 1, product: 'Volvic still water 1.5L' }] } });
    expect(r?.receipt?.items[0].product).toBe('Volvic still water 1.5L');
    expect(tescoShop().items[0].productKey).toBe('volvic still water 1.5l');
  });
});

describe('sharing item prices', () => {
  it('shares product, price for one, shop chain, city and week only', () => {
    const s = { ...onboarded(), expenses: [tescoShop()] };
    expect(sharedPrices(s, at)).toEqual([{ week: '2026-11-30', area: 'London', items: [
      { item_key: 'volvic still water 1.5l', item_name: 'VOLVIC 1.5L', price_pence: 110, chain: 'Tesco' },
      { item_key: 'bananas loose', item_name: 'BANANAS LOOSE', price_pence: 200, chain: 'Tesco' },
    ] }]);
  });
  it('shares nothing when the switch is off, for work, or for unknown shops', () => {
    expect(sharedPrices({ ...onboarded(false), expenses: [tescoShop()] }, at)).toEqual([]);
    expect(sharedPrices({ ...onboarded(), expenses: [{ ...tescoShop(), isWork: true }] }, at)).toEqual([]);
    expect(sharedPrices({ ...onboarded(), expenses: [{ ...tescoShop(), merchant: null }] }, at)).toEqual([]);
  });
  it('rounds the date down to Monday', () => {
    expect(weekStart(new Date('2026-12-06T12:00:00'))).toBe('2026-11-30');
    expect(weekStart(new Date('2026-12-07T12:00:00'))).toBe('2026-12-07');
  });
});

describe('cheaper elsewhere', () => {
  const water = { productKey: 'volvic still water 1.5l', itemName: 'Volvic 1.5L', unitPence: 400, shop: 'Waitrose' };
  it('points to the cheapest other shop', () => {
    const tip = cheaperElsewhere(water, [{ chain: 'Waitrose', reports: 5, usualPence: 400 }, { chain: 'Tesco', reports: 4, usualPence: 250 }, { chain: 'Lidl', reports: 3, usualPence: 260 }]);
    expect(tip).toMatchObject({ chain: 'Tesco', usualPence: 250, savingPence: 150 });
  });
  it('stays quiet for tiny savings or too few reports', () => {
    expect(cheaperElsewhere(water, [{ chain: 'Tesco', reports: 9, usualPence: 390 }])).toBeNull();
    expect(cheaperElsewhere(water, [{ chain: 'Tesco', reports: 2, usualPence: 250 }])).toBeNull();
  });
  it('checks the latest price of recent buys', () => {
    const list = recentProducts([tescoShop()], at);
    expect(list[0]).toEqual({ productKey: 'volvic still water 1.5l', itemName: 'VOLVIC 1.5L', unitPence: 110, shop: 'Tesco' });
    expect(recentProducts([tescoShop()], new Date('2027-02-01'))).toEqual([]);
  });
});

describe('comparing with London', () => {
  const city = cityAveragesFromServer([
    { category: 'Groceries', people: 31, low_pounds: 120, median_pounds: 170, high_pounds: 240 },
    { category: 'Eating out', people: 25, low_pounds: 30, median_pounds: 60, high_pounds: 110 },
    { category: 'Bills', people: 12, low_pounds: 1, median_pounds: 2, high_pounds: 3 },
    { category: 'Bad', people: 'x' },
  ]);
  it('drops groups under 20 people and malformed rows', () => {
    expect(city.map((c) => c.category)).toEqual(['Groceries', 'Eating out']);
  });
  it('says where you sit in the usual range', () => {
    const done = compareWithCity([{ name: 'Groceries', pence: 25000 }, { name: 'Eating out', pence: 2000 }], city, true);
    expect(done.map((c) => [c.category, c.standing])).toEqual([['Groceries', 'above'], ['Eating out', 'below']]);
    const running = compareWithCity([{ name: 'Groceries', pence: 5000 }], city, false);
    expect(running.map((c) => c.standing)).toEqual(['soFar', 'soFar']);
  });
});
