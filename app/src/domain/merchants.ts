import entries from './data/uk_merchants.json';
import { Category } from './types';

/** Normalised form for matching: uppercase, processor prefixes removed, punctuation as spaces. */
const PROCESSOR_PREFIXES = [
  'SQ *', 'SQ*', 'SUMUP *', 'SUMUP*', 'IZ *', 'IZ*', 'ZETTLE_*', 'ZETTLE *', 'PAYPAL *', 'PAYPAL*',
  'PP*', 'SP *', 'SP*', 'CRV*', 'WWW.', 'TST* ', 'TST*', 'GOOGLE *', 'APPLE PAY *',
];
const NOISE = new Set([
  'STORES', 'STORE', 'SUPERSTORE', 'EXPRESS', 'METRO', 'EXTRA', 'LOCAL', 'LTD', 'LIMITED', 'PLC', 'LLP', 'INC',
  'CO', 'UK', 'GB', 'GBR', 'LONDON', 'CONTACTLESS', 'SF', 'SSF', 'PFS', 'CD', 'POS', 'CARD', 'PAYMENT',
  'PURCHASE', 'VIS', 'VISA', 'DEBIT',
]);

export function matchKey(raw: string): string {
  let text = raw.toUpperCase().trim();
  for (const prefix of PROCESSOR_PREFIXES) {
    if (text.startsWith(prefix)) {
      text = text.slice(prefix.length);
      break;
    }
  }
  return text.replace(/[^\p{L}\p{N}&']+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function titleCase(word: string): string {
  if (word === '&') return word;
  if (word.length <= 2 && word !== 'A') return word;
  return word[0] + word.slice(1).toLowerCase();
}

/** "PRET A MANGER 0123 LONDON" → "Pret A Manger" */
export function cleanMerchantName(raw: string): string {
  const words = matchKey(raw).replace(/'/g, '').split(' ').filter((w) => w && !/\d/.test(w));
  const kept = words.filter((w) => !NOISE.has(w));
  const chosen = kept.length ? kept : words;
  return chosen.length ? chosen.map(titleCase).join(' ') : raw.trim();
}

type Entry = { name: string; category: Category; patterns: string[] };
type Pattern = { words: string[]; length: number; index: number };

export class MerchantDictionary {
  private readonly patterns: Pattern[];

  constructor(readonly entries: Entry[]) {
    const list: Pattern[] = [];
    entries.forEach((entry, index) => {
      for (const p of entry.patterns) {
        const key = matchKey(p);
        if (key) list.push({ words: key.split(' '), length: key.length, index });
      }
    });
    // Longer patterns win: "UBER EATS" before "UBER".
    this.patterns = list.sort((a, b) => b.length - a.length || a.index - b.index);
  }

  match(raw: string): { name: string; category: Category } | null {
    const key = matchKey(raw);
    if (!key) return null;
    const words = key.split(' ');
    for (const p of this.patterns) {
      if (containsWords(words, p.words)) {
        const e = this.entries[p.index];
        return { name: e.name, category: e.category };
      }
    }
    return null;
  }
}

function containsWords(words: string[], pattern: string[]): boolean {
  outer: for (let start = 0; start + pattern.length <= words.length; start++) {
    for (let i = 0; i < pattern.length; i++) if (words[start + i] !== pattern[i]) continue outer;
    return true;
  }
  return false;
}

export const ukMerchants = new MerchantDictionary(entries as Entry[]);
