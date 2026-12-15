// Website: Imperial's own E1 Excel form, filled in. The blank form ships with the website (public/forms); each
// value is written into its cell, keeping the form's formulas, dropdowns, tick boxes and layout. Excel works out
// the analysis codes and totals when it opens the file.
import JSZip from 'jszip';
import { claimFileName } from '@/domain/claimExport';
import { Cell, e1Pages } from '@/domain/e1';
import { Profile } from '@/domain/types';
import { Claim } from '@/domain/work';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const colNum = (ref: string) => ref.replace(/\d+/g, '').split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

function setCell(doc: XMLDocument, ref: string, value: Cell) {
  const rowNo = ref.replace(/\D+/g, '');
  const data = doc.getElementsByTagNameNS(NS, 'sheetData')[0];
  let row = Array.from(data.getElementsByTagNameNS(NS, 'row')).find((r) => r.getAttribute('r') === rowNo);
  if (!row) {
    row = doc.createElementNS(NS, 'row');
    row.setAttribute('r', rowNo);
    const after = Array.from(data.getElementsByTagNameNS(NS, 'row')).find((r) => Number(r.getAttribute('r')) > Number(rowNo));
    data.insertBefore(row, after ?? null);
  }
  let c = Array.from(row.getElementsByTagNameNS(NS, 'c')).find((x) => x.getAttribute('r') === ref);
  if (!c) {
    c = doc.createElementNS(NS, 'c');
    c.setAttribute('r', ref);
    const after = Array.from(row.getElementsByTagNameNS(NS, 'c')).find((x) => colNum(x.getAttribute('r') ?? '') > colNum(ref));
    row.insertBefore(c, after ?? null);
  }
  while (c.firstChild) c.removeChild(c.firstChild);
  c.removeAttribute('t');
  if (typeof value === 'string') {
    if (!value) return;
    c.setAttribute('t', 'inlineStr');
    const is = doc.createElementNS(NS, 'is'), t = doc.createElementNS(NS, 't');
    t.setAttribute('xml:space', 'preserve');
    t.textContent = value;
    is.appendChild(t); c.appendChild(is);
  } else {
    if (typeof value === 'boolean') c.setAttribute('t', 'b');
    const v = doc.createElementNS(NS, 'v');
    v.textContent = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
    c.appendChild(v);
  }
}

async function fillOne(template: ArrayBuffer, cells: Record<string, Cell>): Promise<Blob> {
  const zip = await JSZip.loadAsync(template);
  const path = 'xl/worksheets/sheet1.xml';
  const doc = new DOMParser().parseFromString(await zip.file(path)!.async('string'), 'application/xml');
  for (const [ref, v] of Object.entries(cells)) setCell(doc, ref, v);
  // Drop the blank form's saved results (all zero), so every app works the codes and totals out afresh.
  for (const f of Array.from(doc.getElementsByTagNameNS(NS, 'f'))) {
    const c = f.parentNode as Element;
    for (const v of Array.from(c.getElementsByTagNameNS(NS, 'v'))) c.removeChild(v);
  }
  zip.file(path, new XMLSerializer().serializeToString(doc));
  // Have Excel recalculate the codes and totals when it opens the file.
  const wb = await zip.file('xl/workbook.xml')!.async('string');
  zip.file('xl/workbook.xml', wb.replace(/<calcPr([^>]*?)\/>/, (_m, a: string) => `<calcPr${a.replace(/\sfullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"/>`));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function download(blob: Blob, file: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Downloads the filled E1 (a zip of several forms if one isn't enough). Returns how many forms. */
export async function downloadE1(c: Claim, profile: Profile): Promise<number> {
  const template = await (await fetch('/forms/imperial-E1.xlsx')).arrayBuffer();
  const pages = e1Pages(c, profile);
  const base = `E1 - ${claimFileName(c).replace('Expense claim - ', '')}`;
  if (pages.length === 1) { download(await fillOne(template, pages[0]), `${base}.xlsx`); return 1; }
  const zip = new JSZip();
  for (let i = 0; i < pages.length; i++) zip.file(`${base} - form ${i + 1} of ${pages.length}.xlsx`, await fillOne(template, pages[i]));
  download(await zip.generateAsync({ type: 'blob' }), `${base}.zip`);
  return pages.length;
}
