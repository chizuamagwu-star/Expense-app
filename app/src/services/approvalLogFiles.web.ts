// Website: the approver's "Approvals I've handled" log as an Excel file, built in the browser.
import writeXlsxFile, { Row } from 'write-excel-file/browser';
import { Handled, handledRows } from '@/domain/approvalLog';

export const logExcel = true;

export async function downloadLogExcel(list: Handled[]): Promise<void> {
  const pounds = (p: number) => ({ value: p / 100, type: Number, format: '£#,##0.00' });
  const head = ['Answered on', 'Answer', 'Claimant', 'Staff/student no.', 'Claim', 'Claim to', 'Dates', 'Items', 'Total', 'VAT', 'Cost centre', 'Project', 'Note', 'Answered as'];
  const data = [
    [{ value: 'Approvals I’ve handled', fontWeight: 'bold' }],
    [],
    head.map((h) => ({ value: h, fontWeight: 'bold' as const })),
    ...handledRows(list).map((r) => [
      { value: new Date(`${r.answeredOn}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' }, r.decision, r.claimant, r.staffId, r.claim, r.payer, r.dates, r.items,
      pounds(r.totalPence), r.vatPence ? pounds(r.vatPence) : null, r.costCentre, r.project, { value: r.note, wrap: true }, r.approvedAs,
    ]),
  ] as Row[];
  const blob = await writeXlsxFile(data, { sheet: 'Approvals', columns: [12, 10, 20, 14, 26, 16, 20, 7, 11, 10, 12, 12, 36, 18].map((width) => ({ width })) }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `Approvals I've handled - ${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
