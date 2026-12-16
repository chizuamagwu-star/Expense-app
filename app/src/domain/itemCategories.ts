import { Category } from './types';

/**
 * Guesses the category of a single product, so a supermarket receipt can be split:
 * paracetamol goes to Health, shampoo to Personal care, a phone charger to Shopping.
 * Returns null when the merchant's category should be used.
 */
const KEYWORDS: [Category, string[]][] = [
  ['Health', ['paracetamol', 'ibuprofen', 'aspirin', 'plaster', 'plasters', 'vitamin', 'vitamins', 'antiseptic', 'lemsip', 'calpol', 'nurofen', 'gaviscon', 'piriton', 'condom', 'condoms', 'medicine', 'tablets', 'capsules']],
  ['Personal care', ['shampoo', 'conditioner', 'toothpaste', 'toothbrush', 'deodorant', 'razor', 'razors', 'lotion', 'moisturiser', 'shower gel', 'body wash', 'soap', 'mascara', 'lipstick', 'tampons', 'sanitary', 'cotton pads', 'hair dye', 'nappies']],
  ['Fitness', ['whey', 'protein powder', 'creatine', 'yoga mat', 'resistance band', 'dumbbell', 'dumbbells', 'kettlebell', 'gym pass', 'gym membership', 'skipping rope']],
  ['Shopping', ['charger', 'cable', 'batteries', 'battery', 'headphones', 'socks', 't-shirt', 'tshirt', 'mug', 'candle', 'light bulb', 'bulb', 'plates', 'towel', 'card', 'gift', 'wrapping paper', 'notebook', 'pen', 'pens']],
  ['Entertainment', ['magazine', 'dvd', 'game', 'lottery', 'lotto', 'scratchcard']],
  ['Eating out', ['meal deal', 'hot food', 'coffee to go', 'latte', 'cappuccino', 'sandwich meal']],
];

export function guessItemCategory(name: string): Category | null {
  const text = ` ${name.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ')} `;
  for (const [category, words] of KEYWORDS) {
    if (words.some((w) => text.includes(` ${w} `))) return category;
  }
  return null;
}
