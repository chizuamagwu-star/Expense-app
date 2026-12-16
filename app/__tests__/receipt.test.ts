import { manualExpense, receiptExpense } from '@/domain/manualEntry';
import { checkReceipt, editLine, parseReceiptText, parseTillScreenText } from '@/domain/receipt';

const TESCO = `TESCO
Express Peckham
VAT No 220430231
WARBURTONS TOASTIE   £1.45
2 x BANANAS 0.20     £0.40
PARACETAMOL 16S      £0.39
CLUBCARD PRICE      -£0.50
SUBTOTAL             £1.74
TOTAL                £1.74
CONTACTLESS          £1.74
CHANGE DUE           £0.00
06/12/26 14:32`;

test('reads a supermarket receipt', () => {
  const r = parseReceiptText(TESCO);
  expect(r.merchant).toBe('Tesco');
  expect(r.totalPence).toBe(174);
  expect(r.date).toBe('2026-12-06');
  expect(r.items).toEqual([
    { name: 'WARBURTONS TOASTIE', pricePence: 145, quantity: 1 },
    { name: 'BANANAS', pricePence: 40, quantity: 2 },
    { name: 'PARACETAMOL 16S', pricePence: 39, quantity: 1 },
    { name: 'CLUBCARD PRICE', pricePence: -50, quantity: 1 },
  ]);
});
test('a scanned receipt becomes a split expense', () => {
  const e = receiptExpense(parseReceiptText(TESCO), new Date('2026-12-06T14:32:00Z'));
  expect(e).toMatchObject({ merchant: 'Tesco', category: 'Groceries', amountPence: 174, source: 'receipt' });
  expect(e.items.find((i) => i.name.startsWith('PARACETAMOL'))?.category).toBe('Health');
});
test('reads the amount off a card machine screen', () => {
  expect(parseTillScreenText('Contactless\nAMOUNT\n£23.80\nPresent card')).toBe(2380);
  expect(parseTillScreenText('TOTAL TO PAY £7.15')).toBe(715);
  expect(parseTillScreenText('Table 4\n12.00\n3.50')).toBe(1200);
  expect(parseTillScreenText('Welcome')).toBeNull();
});
test('typed in later: item, price and shop', () => {
  const e = manualExpense({ what: 'Oat milk', pricePence: 140, where: 'Lidl Peckham', occurredAt: new Date('2026-12-04T12:00:00Z') });
  expect(e).toMatchObject({ merchant: 'Lidl', category: 'Groceries', amountPence: 140, status: 'confirmed' });
  expect(e.items[0]).toMatchObject({ name: 'Oat milk', normalisedName: 'oat milk', pricePence: 140 });
  const h = manualExpense({ what: 'Haircut', pricePence: 1200, occurredAt: new Date() });
  expect(h.category).toBe('Other');
});


describe('checking a read receipt', () => {
  const items = [
    { name: 'Milk', pricePence: 145, quantity: 1 },
    { name: 'Bananas', pricePence: 98, quantity: 1 },
    { name: 'Clubcard price', pricePence: -20, quantity: 1 },
  ];
  it('adds up when the lines match the total, discounts included', () => {
    expect(checkReceipt(items, 223)).toEqual({ itemsPence: 223, differencePence: 0, addsUp: true });
  });
  it('flags a missing line', () => {
    expect(checkReceipt(items, 333)).toEqual({ itemsPence: 223, differencePence: 110, addsUp: false });
  });
  it('has nothing to check without lines or a total', () => {
    expect(checkReceipt([], 100)).toBeNull();
    expect(checkReceipt(items, null)).toBeNull();
  });
  it('edits or removes a line', () => {
    const r = { merchant: 'Tesco', merchantRaw: 'TESCO', totalPence: 223, date: null, items };
    expect(editLine(r, 1, { name: ' Bananas loose ', pricePence: 110, quantity: 1 }).items[1]).toEqual({ name: 'Bananas loose', pricePence: 110, quantity: 1 });
    expect(editLine(r, 2, { name: '', pricePence: -20, quantity: 1 }).items).toHaveLength(2);
    expect(r.items).toHaveLength(3);
  });
});
