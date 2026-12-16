// Phone app: the PDF, Excel, claim pack and form filling come with the app store build. For now the claim is
// shared as text (email it from the share sheet), as before. The website has the full set.
import { Share } from 'react-native';
import { claimCsv, claimEmail, Claim } from '@/domain/work';
import { ClaimForm } from '@/domain/types';

export const fullExports = false;
export type FormBox = { name: string; kind: 'text' | 'other' };

export async function emailClaim(c: Claim, claimant: string): Promise<'shared' | 'mailto' | 'cancelled'> {
  const { subject, body } = claimEmail(c, claimant || null);
  try { const r = await Share.share({ title: subject, message: `${subject}\n\n${body}` }); return r.action === Share.dismissedAction ? 'cancelled' : 'shared'; } catch { return 'cancelled'; }
}
export async function downloadPdf(c: Claim, claimant: string) { return (await emailClaim(c, claimant)) !== 'cancelled'; }
export async function downloadExcel(c: Claim) { try { await Share.share({ title: c.name, message: claimCsv(c) }); return true; } catch { return false; } }
export async function downloadPack(_c: Claim, _claimant: string) { return false; }
export async function pickPdf(): Promise<{ dataUrl: string; fileName: string } | null> { return null; }
export async function formBoxes(_dataUrl: string): Promise<FormBox[]> { return []; }
export async function saveFormPdf(_id: string, _dataUrl: string) { /* website only for now */ }
export async function hasFormPdf(_id: string) { return false; }
export async function fillForm(_form: ClaimForm, _c: Claim, _claimant: string) { return false; }
