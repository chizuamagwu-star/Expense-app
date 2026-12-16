import { emptyState, Expense, LineItem, newId } from '@/domain/types';

export function expense(p: Partial<Expense> & { amountPence: number; occurredAt: string }): Expense {
  return {
    id: newId(), currency: 'GBP', merchant: null, merchantRaw: '', category: null, isWork: false,
    status: 'auto', confidence: 1, note: null, source: 'manual', items: [], createdAt: p.occurredAt, ...p,
  };
}
export function item(name: string, pricePence: number, category: string | null = null): LineItem {
  return { id: newId(), name, normalisedName: name.toLowerCase(), pricePence, quantity: 1, category };
}
export { emptyState };
