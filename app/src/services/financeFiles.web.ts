// Website: the finance team's month as one Excel file, built in the browser.
import writeXlsxFile, { Row } from 'write-excel-file/browser';
import { FinanceClaim, monthRows } from '@/domain/finance';
import { SECTIONS } from '@/domain/claimSections';

export const financeExcel = true;

export async function downloadFinanceExcel(list: FinanceClaim[], teamName: string): Promise<void> {
  const pounds = (p: number) => ({ value: p / 100, type: Number, format: '£#,##0.00' });
  const date = (d: string) => (d ? { value: new Date(`${d}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' } : null);
  const head = ['Claimant', 'Staff/student no.', 'Claim', 'Cost centre', 'Project', 'Date', 'Shop', 'Section', 'Claimed', 'VAT', 'Supplier VAT no.', 'Approved by', 'Approved on', 'Finance approved on', 'Paid on'];
  const rows = monthRows(list);
  const data = [
    [{ value: `Expense claims: ${teamName}`, fontWeight: 'bold' }],
    [],
    head.map((h) => ({ value: h, fontWeight: 'bold' as const })),
    ...rows.map((r) => [r.claimant, r.staffId, r.claim, r.costCentre, r.project, date(r.date), r.shop,
      SECTIONS.find((s) => s.key === r.section)?.label ?? r.section, pounds(r.claimedPence), r.vatPence ? pounds(r.vatPence) : null, r.vatNumber,
      r.approvedBy, date(r.approvedOn), date(r.financeOn), date(r.paidOn)]),
  ] as Row[];
  const blob = await writeXlsxFile(data, { sheet: 'Claims', columns: [14, 14, 26, 12, 12, 12, 20, 14, 11, 10, 16, 20, 12, 14, 12].map((width) => ({ width })) }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `Expense claims - ${teamName.replace(/[\\/:*?"<>|#%]+/g, ' ').trim()} - ${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
