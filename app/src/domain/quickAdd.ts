import { parseAmountToken } from './money';

export type QuickAddEntry = {
  pence: number; // negative for a refund
  description: string;
  isCash: boolean;
  isWork: boolean;
  daysAgo: number;
};

export class QuickAddError extends Error {
  constructor(readonly reason: 'empty' | 'noAmount' | 'moreThanOneAmount') {
    super(reason);
  }
}

const FILLERS = new Set(['on', 'for', 'at']);

/** "cash 12 haircut", "£4.50 coffee", "refund 10 amazon", "tesco £30 yesterday" */
export function parseQuickAdd(text: string): QuickAddEntry {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (!tokens.length) throw new QuickAddError('empty');

  let pence: number | null = null;
  const words: string[] = [];
  let isCash = false, isWork = false, isRefund = false, daysAgo = 0;

  for (const token of tokens) {
    switch (token.toLowerCase()) {
      case 'cash': isCash = true; continue;
      case 'card': case 'today': continue;
      case 'work': isWork = true; continue;
      case 'refund': case 'refunded': isRefund = true; continue;
      case 'yesterday': daysAgo = 1; continue;
    }
    const amount = parseAmountToken(token);
    if (amount !== null) {
      if (pence !== null) throw new QuickAddError('moreThanOneAmount');
      pence = amount;
    } else {
      words.push(token);
    }
  }
  if (pence === null) throw new QuickAddError('noAmount');
  while (words.length && FILLERS.has(words[0].toLowerCase())) words.shift();
  return { pence: isRefund ? -pence : pence, description: words.join(' '), isCash, isWork, daysAgo };
}

/**
 * Reads amounts as Shortcuts and tills show them: "£12.40", "12,40", "GBP 12.40",
 * "-£5.00" or "(£5.00)" for refunds. Returns pence and currency, or null.
 */
export function parseFlexibleAmount(text: string, defaultCurrency = 'GBP'): { pence: number; currency: string } | null {
  let s = text.trim();
  if (!s) return null;
  let negative = false;
  if (/^[-−]/.test(s)) { negative = true; s = s.slice(1); }
  if (s.startsWith('(') && s.endsWith(')')) { negative = true; s = s.slice(1, -1); }
  let currency = defaultCurrency;
  const symbols: Record<string, string> = { '£': 'GBP', '€': 'EUR', $: 'USD' };
  for (const [symbol, code] of Object.entries(symbols)) {
    if (s.includes(symbol)) { currency = code; s = s.split(symbol).join(''); }
  }
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (letters) {
    if (letters.length !== 3) return null;
    currency = letters.toUpperCase();
    s = s.replace(/[A-Za-z]/g, '');
  }
  s = s.trim();
  if (/^[-−]/.test(s)) { negative = true; s = s.slice(1); }
  s = s.replace(/[\s ]/g, '');
  if (!s || !/^[\d.,]+$/.test(s)) return null;

  let whole = s, fraction = '';
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (last >= 0 && s.length - last - 1 >= 1 && s.length - last - 1 <= 2) {
    whole = s.slice(0, last);
    fraction = s.slice(last + 1);
  }
  whole = whole.replace(/[.,]/g, '');
  if (!whole && !fraction) return null;
  const total = parseInt(whole || '0', 10) * 100 + (fraction ? parseInt(fraction.padEnd(2, '0'), 10) : 0);
  return { pence: negative ? -total : total, currency };
}
