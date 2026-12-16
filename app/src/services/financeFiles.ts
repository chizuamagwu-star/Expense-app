// Phone app: the finance view is used on the website; the Excel download comes with the app store build.
import { FinanceClaim } from '@/domain/finance';

export const financeExcel = false;
export async function downloadFinanceExcel(_list: FinanceClaim[], _teamName: string): Promise<void> { /* website only */ }
