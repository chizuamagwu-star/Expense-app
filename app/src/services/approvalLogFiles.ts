// Phone app: the approvals log Excel comes with the app store build; the website downloads it now.
import { Handled } from '@/domain/approvalLog';

export const logExcel = false;
export async function downloadLogExcel(_list: Handled[]): Promise<void> { /* website only */ }
