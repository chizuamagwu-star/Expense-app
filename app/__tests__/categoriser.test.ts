import { categorise, withRule } from '@/domain/categoriser';
import { cleanMerchantName, matchKey, ukMerchants } from '@/domain/merchants';
import { guessItemCategory } from '@/domain/itemCategories';

test('cleans bank-style merchant names', () => {
  expect(cleanMerchantName('SQ *JOES COFFEE LTD')).toBe("Joes Coffee");
  expect(matchKey('PAYPAL *Spotify')).toBe('SPOTIFY');
});
test('knows big UK shops', () => {
  expect(ukMerchants.match('TESCO STORES 3021')).toMatchObject({ name: 'Tesco', category: 'Groceries' });
  expect(ukMerchants.match('TFL TRAVEL CH')?.category).toBe('Transport');
});
test('the user’s rule beats everything', async () => {
  const rules = withRule([], 'Tesco', 'Eating out', false);
  const g = await categorise('TESCO STORES 3021', rules, { model: async () => ({ category: 'Bills', confidence: 0.99 }) });
  expect(g).toMatchObject({ category: 'Eating out', source: 'userRule', confidence: 1 });
});
test('falls back to the AI, then Other', async () => {
  const ai = await categorise('Zebra Nail Bar', [], { model: async () => ({ category: 'Personal care', confidence: 0.8 }) });
  expect(ai).toMatchObject({ category: 'Personal care', source: 'model' });
  const none = await categorise('Zebra Nail Bar', [], { model: async () => ({ category: 'Made up', confidence: 1 }) });
  expect(none).toMatchObject({ category: 'Other', source: 'fallback' });
  expect(none.confidence).toBeLessThan(0.7);
});
test('guesses item categories for split receipts', () => {
  expect(guessItemCategory('PARACETAMOL 16S')).toBe('Health');
  expect(guessItemCategory('Head & Shoulders Shampoo')).toBe('Personal care');
  expect(guessItemCategory('Bananas')).toBeNull();
});
