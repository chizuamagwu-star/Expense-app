import { cleanMerchantName, MerchantDictionary, ukMerchants } from './merchants';
import { Category, CATEGORIES, MerchantRule, OTHER } from './types';

export const REVIEW_THRESHOLD = 0.7;

export type CategoryGuess = {
  merchant: string | null;
  category: Category;
  confidence: number;
  source: 'userRule' | 'dictionary' | 'model' | 'fallback';
  isWork: boolean | null;
};

/** An AI that suggests a category; returns null when unavailable. */
export type CategoryModel = (merchant: string, categories: readonly string[]) => Promise<{ category: string; confidence: number } | null>;

/** Order: the user's own rule, the bundled UK merchant list, the AI, then "Other". */
export async function categorise(
  rawMerchant: string,
  rules: MerchantRule[],
  options: { dictionary?: MerchantDictionary; model?: CategoryModel } = {},
): Promise<CategoryGuess> {
  const dictionary = options.dictionary ?? ukMerchants;
  const match = dictionary.match(rawMerchant);
  const merchant = match?.name ?? (rawMerchant.trim() ? cleanMerchantName(rawMerchant) : null);

  const rule = merchant ? rules.find((r) => r.merchant === merchant) : undefined;
  if (rule) return { merchant, category: rule.category, confidence: 1, source: 'userRule', isWork: rule.isWork };
  if (match) return { merchant, category: match.category, confidence: 0.9, source: 'dictionary', isWork: null };
  if (options.model && merchant) {
    const answer = await options.model(merchant, CATEGORIES);
    if (answer && (CATEGORIES as readonly string[]).includes(answer.category)) {
      return { merchant, category: answer.category, confidence: Math.min(Math.max(answer.confidence, 0), 1), source: 'model', isWork: null };
    }
  }
  return { merchant, category: OTHER, confidence: 0.3, source: 'fallback', isWork: null };
}

/** Saves (or updates) the user's choice for a merchant. */
export function withRule(rules: MerchantRule[], merchant: string, category: Category, isWork: boolean): MerchantRule[] {
  const others = rules.filter((r) => r.merchant !== merchant);
  return [...others, { merchant, category, isWork }];
}
