// Website: real claim files made in the browser. Nothing is uploaded: the PDF, Excel file and claim pack
// are built here from what's on this device, then shared, emailed or downloaded.
import JSZip from 'jszip';
import { PDFDocument, PDFFont, PDFPage, PDFTextField, rgb, StandardFonts } from 'pdf-lib';
import writeXlsxFile, { Row } from 'write-excel-file/browser';
import { merchantName } from '@/domain/breakdown';
import { ClaimRow, claimFileName, claimRows, formValue } from '@/domain/claimExport';
import { format, money } from '@/domain/money';
import { dayKey } from '@/domain/month';
import { ClaimForm } from '@/domain/types';
import { Claim, claimEmail, claimVat, claimVatTotal } from '@/domain/work';
import { approvalStamp } from '@/domain/approvalRecord';
import { getPhotos, savePhotos } from './photos';

export const fullExports = true;
const gbp = (p: number) => format(money(p));
const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// The PDF's built-in font covers Western European letters, £ and ·. Anything else becomes something close, or "?".
const WIN_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const pdfText = (s: string) => s.replace(/[−‐‑]/g, '-').replace(/[   ]/g, ' ')
  .replace(/[^\n\x20-\x7e\xa0-\xff]/g, (ch) => (WIN_EXTRA.includes(ch) ? ch : '?'));

async function photosFor(c: Claim) { return getPhotos(c.lines.map((l) => l.expense.id)); }

function download(blob: Blob, file: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Photo as JPEG or PNG bytes; other formats (HEIC from some phones, WebP) are redrawn as JPEG. */
async function imageBytes(dataUrl: string): Promise<{ bytes: Uint8Array; png: boolean } | null> {
  const m = /^data:image\/(jpe?g|png)/i.exec(dataUrl);
  try {
    if (m) return { bytes: new Uint8Array(await (await fetch(dataUrl)).arrayBuffer()), png: m[1].toLowerCase() === 'png' };
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    canvas.getContext('2d')?.drawImage(img, 0, 0);
    const jpeg = canvas.toDataURL('image/jpeg', 0.85);
    return { bytes: new Uint8Array(await (await fetch(jpeg)).arrayBuffer()), png: false };
  } catch { return null; }
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of pdfText(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width || !line) line = next;
      else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}

/** The claim as a real PDF: the list of work items, the total and VAT, then one page per receipt photo. */
export async function claimPdfBytes(c: Claim, claimant: string): Promise<Uint8Array> {
  const photos = await photosFor(c);
  const doc = await PDFDocument.create();
  doc.setTitle(pdfText(`Expense claim: ${c.name}`));
  doc.setCreator('Expense app');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 48;
  const ink = rgb(0.11, 0.11, 0.12), grey = rgb(0.4, 0.4, 0.42), rule = rgb(0.85, 0.85, 0.87);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const text = (s: string, x: number, size: number, f = font, colour = ink) => page.drawText(pdfText(s), { x, y, size, font: f, color: colour });
  const right = (s: string, xr: number, size: number, f = font) => text(s, xr - f.widthOfTextAtSize(pdfText(s), size), size, f);

  text(`Expense claim: ${c.name}`, M, 20, bold); y -= 26;
  if (c.payer) { text(`Claim to: ${c.payer}`, M, 12, bold); y -= 18; }
  const meta = [claimant, c.dated ? `${niceDay(c.from)}${c.to !== c.from ? ` to ${niceDay(c.to)}` : ''}` : '', `${c.lines.length} ${c.lines.length === 1 ? 'purchase' : 'purchases'}`].filter(Boolean).join(' · ');
  text(meta, M, 11, font, grey); y -= 30;

  const cols = { date: M, shop: M + 78, what: M + 196, amt: W - M };
  const header = () => {
    for (const [k, label] of [['date', 'DATE'], ['shop', 'SHOP'], ['what', 'WHAT']] as const) text(label, cols[k], 8.5, bold, grey);
    right('CLAIMED', cols.amt, 8.5, bold); y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: rule }); y -= 14;
  };
  header();
  for (const l of c.lines) {
    const e = l.expense;
    const what = l.workItems.length
      ? l.workItems.map((i) => `${i.quantity > 1 ? `${i.quantity} x ` : ''}${i.product ?? i.name}${i.offPence ? ` (${gbp(i.offPence)} off)` : ''}`).join(', ')
      : e.category ?? 'Purchase';
    const notes = [
      l.personalPence ? `Receipt total ${gbp(e.amountPence)}; ${l.personalCount} personal ${l.personalCount === 1 ? 'item' : 'items'} (${gbp(l.personalPence)}) not claimed` : '',
      e.adjustments?.length ? `Prices include ${e.adjustments.map((a) => `${a.name} ${a.pence < 0 ? '-' : ''}${gbp(Math.abs(a.pence))}`).join(', ')}, shared across items` : '',
      claimVat(l) ? `VAT included: ${gbp(claimVat(l))}` : '',
    ].filter(Boolean);
    const whatLines = wrap(what, font, 10, cols.amt - cols.what - 70);
    const noteLines = notes.flatMap((n) => wrap(n, font, 8.5, cols.amt - cols.what - 70));
    const shopLines = wrap(merchantName(e), font, 10, cols.what - cols.shop - 8);
    const height = Math.max(whatLines.length * 13 + noteLines.length * 11, shopLines.length * 13) + 10;
    if (y - height < M + 40) { newPage(); header(); }
    const top = y;
    text(niceDay(dayKey(new Date(e.occurredAt))), cols.date, 10);
    right(gbp(l.workPence), cols.amt, 10, bold);
    shopLines.forEach((s, i) => { y = top - i * 13; text(s, cols.shop, 10); });
    y = top;
    for (const s of whatLines) { text(s, cols.what, 10); y -= 13; }
    for (const s of noteLines) { text(s, cols.what, 8.5, font, grey); y -= 11; }
    y = top - height + 6;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: rule }); y -= 14;
  }
  if (y < M + 70) newPage();
  y -= 4;
  text('Total to pay back', M, 13, bold); right(gbp(c.totalPence), cols.amt, 13, bold); y -= 18;
  if (claimVatTotal(c)) { text('of which VAT (from the receipts)', M, 10, font, grey); right(gbp(claimVatTotal(c)), cols.amt, 10); y -= 16; }
  if (c.personalPence) { y -= 6; for (const s of wrap(`Personal items on these receipts (${gbp(c.personalPence)}) were paid personally and are not claimed.`, font, 9, W - 2 * M)) { text(s, M, 9, font, grey); y -= 12; } }
  const missing = c.lines.filter((l) => !(photos[l.expense.id] ?? []).length).length;
  if (missing) { y -= 6; text(`${missing} ${missing === 1 ? 'purchase has' : 'purchases have'} no receipt photo (for example a card tap).`, M, 9, font, grey); y -= 12; }

  // The approval record: who approved it, when, and whether anything changed afterwards.
  const stamp = approvalStamp(c);
  if (stamp) {
    const green = rgb(0.12, 0.44, 0.36), red = rgb(0.7, 0.15, 0.12);
    const body = stamp.lines.flatMap((s) => wrap(s, font, 10, W - 2 * M - 24));
    const warn = stamp.changed ? wrap(stamp.changed, bold, 10, W - 2 * M - 24) : [];
    const h = 30 + body.length * 14 + (warn.length ? warn.length * 14 + 6 : 0);
    if (y - h < M) newPage();
    y -= 14;
    page.drawRectangle({ x: M, y: y - h + 12, width: W - 2 * M, height: h, borderColor: stamp.changed ? red : green, borderWidth: 1.2 });
    y -= 4;
    text('APPROVAL RECORD', M + 12, 8.5, bold, stamp.changed ? red : green); y -= 16;
    for (const s of body) { text(s, M + 12, 10); y -= 14; }
    if (warn.length) { y -= 4; for (const s of warn) { page.drawText(pdfText(s), { x: M + 12, y, size: 10, font: bold, color: red }); y -= 14; } }
  }

  for (const l of c.lines) {
    const list = photos[l.expense.id] ?? [];
    for (let n = 0; n < list.length; n++) {
      const img = await imageBytes(list[n]);
      if (!img) continue;
      const pic = img.png ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
      newPage();
      const caption = `Receipt: ${merchantName(l.expense)} · ${niceDay(dayKey(new Date(l.expense.occurredAt)))}${list.length > 1 ? ` (part ${n + 1} of ${list.length})` : ''} · claimed ${gbp(l.workPence)} of ${gbp(l.expense.amountPence)}`;
      for (const s of wrap(caption, font, 10, W - 2 * M)) { text(s, M, 10, font, grey); y -= 14; }
      const s = Math.min((W - 2 * M) / pic.width, (y - M) / pic.height, 1.5);
      page.drawImage(pic, { x: M, y: y - pic.height * s, width: pic.width * s, height: pic.height * s });
    }
  }
  return doc.save();
}

const pdfBlob = async (c: Claim, claimant: string) => new Blob([(await claimPdfBytes(c, claimant)) as BlobPart], { type: 'application/pdf' });

export async function downloadPdf(c: Claim, claimant: string): Promise<boolean> {
  download(await pdfBlob(c, claimant), `${claimFileName(c)}.pdf`);
  return true;
}

/** The approval record under the total, and a red line if the claim changed after approval. */
function stampRows(c: Claim): Row[] {
  const s = approvalStamp(c);
  if (!s) return [];
  return [[], [{ value: 'Approval record', fontWeight: 'bold' }], ...s.lines.map((l) => [l]), ...(s.changed ? [[{ value: s.changed, fontWeight: 'bold', color: '#B3261E' }]] : [])] as Row[];
}

function excelRows(c: Claim, rows: ClaimRow[]): Row[] {
  const pounds = (p: number) => ({ value: p / 100, type: Number, format: '£#,##0.00' });
  const head = ['Date', 'Shop', 'Category', 'What', 'Claimed', 'VAT in claimed', 'Supplier VAT no.', 'Receipt total', 'Paid personally', 'Receipt photo'];
  return [
    [{ value: `Expense claim: ${c.name}`, fontWeight: 'bold' }],
    [c.payer ? `Claim to: ${c.payer}` : ''],
    [],
    head.map((h) => ({ value: h, fontWeight: 'bold' as const })),
    ...rows.map((r) => [
      { value: new Date(`${r.date}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' },
      r.shop, r.category, { value: r.what, wrap: true }, pounds(r.claimedPence), r.vatPence ? pounds(r.vatPence) : null, r.vatNumber,
      pounds(r.receiptPence), r.personalPence ? pounds(r.personalPence) : null,
      r.photos.length ? r.photos.map((p) => `${p}.jpg`).join('; ') : 'No photo',
    ]),
    [null, null, null, { value: 'Total to pay back', fontWeight: 'bold' }, { ...pounds(c.totalPence), fontWeight: 'bold' }, claimVatTotal(c) ? pounds(claimVatTotal(c)) : null, null],
    ...stampRows(c),
  ] as Row[];
}

async function excelBlob(c: Claim, rows: ClaimRow[]): Promise<Blob> {
  return writeXlsxFile(excelRows(c, rows), { sheet: 'Claim', columns: [{ width: 12 }, { width: 22 }, { width: 14 }, { width: 44 }, { width: 11 }, { width: 14 }, { width: 16 }, { width: 13 }, { width: 15 }, { width: 46 }] }).toBlob();
}

const photoCounts = (photos: Record<string, string[]>) => Object.fromEntries(Object.entries(photos).map(([k, v]) => [k, v.length]));

export async function downloadExcel(c: Claim): Promise<boolean> {
  const rows = claimRows(c, photoCounts(await photosFor(c)));
  download(await excelBlob(c, rows), `${claimFileName(c)}.xlsx`);
  return true;
}

/** One zip: every receipt photo named "date shop £claimed.jpg" to match the Excel file, plus the Excel file and the PDF. */
export async function downloadPack(c: Claim, claimant: string): Promise<boolean> {
  const photos = await photosFor(c);
  const rows = claimRows(c, photoCounts(photos));
  const zip = new JSZip();
  const folder = zip.folder('Receipts')!;
  c.lines.forEach((l, i) => {
    (photos[l.expense.id] ?? []).forEach((src, n) => {
      const ext = /^data:image\/png/i.test(src) ? 'png' : 'jpg';
      folder.file(`${rows[i].photos[n]}.${ext}`, src.split(',')[1] ?? '', { base64: true });
    });
  });
  const name = claimFileName(c);
  zip.file(`${name}.xlsx`, await excelBlob(c, rows.map((r) => ({ ...r, photos: r.photos.map((p) => `Receipts/${p}`) }))));
  zip.file(`${name}.pdf`, await claimPdfBytes(c, claimant));
  download(await zip.generateAsync({ type: 'blob' }), `${name}.zip`);
  return true;
}

/**
 * Email: where the browser can share files (phones, Safari, Chrome on Windows), the share sheet opens with the PDF
 * attached and the message written. Otherwise the PDF downloads and an email opens with the subject and message,
 * ready for you to attach it. Returns 'shared', 'mailto' or 'cancelled'.
 */
export async function emailClaim(c: Claim, claimant: string): Promise<'shared' | 'mailto' | 'cancelled'> {
  const { subject, body } = claimEmail(c, claimant || null);
  const file = new File([await pdfBlob(c, claimant)], `${claimFileName(c)}.pdf`, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: subject, text: `${subject}\n\n${body}` }); return 'shared'; } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  download(file, file.name);
  const attachNote = body.replace('Receipts are attached.', 'The claim (with receipts) is attached as a PDF.');
  window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(attachNote)}`;
  return 'mailto';
}

// ——— Your school's or company's own claim form (a fillable PDF) ———

export type FormBox = { name: string; kind: 'text' | 'other' };

/** Pick a PDF from the device. Returns its data URL and name, or null if cancelled. */
export function pickPdf(): Promise<{ dataUrl: string; fileName: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/pdf,.pdf';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) { resolve(null); return; }
      const r = new FileReader();
      r.onload = () => resolve({ dataUrl: String(r.result), fileName: f.name });
      r.onerror = () => resolve(null);
      r.readAsDataURL(f);
    };
    input.click();
  });
}

/** The boxes in a fillable PDF. An empty list means it has none (often a scanned paper form). */
export async function formBoxes(dataUrl: string): Promise<FormBox[]> {
  const doc = await PDFDocument.load(await (await fetch(dataUrl)).arrayBuffer(), { ignoreEncryption: true });
  return doc.getForm().getFields().map((f) => ({ name: f.getName(), kind: f instanceof PDFTextField ? 'text' : 'other' }));
}

export const saveFormPdf = (id: string, dataUrl: string) => savePhotos(`form:${id}`, [dataUrl]);
export async function hasFormPdf(id: string) { return !!(await getPhotos([`form:${id}`]))[`form:${id}`]?.[0]; }

/** Fills in the form's boxes for this claim and downloads it. The boxes stay editable. */
export async function fillForm(form: ClaimForm, c: Claim, claimant: string): Promise<boolean> {
  const src = (await getPhotos([`form:${form.id}`]))[`form:${form.id}`]?.[0];
  if (!src) return false;
  const doc = await PDFDocument.load(await (await fetch(src)).arrayBuffer(), { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pdfForm = doc.getForm();
  for (const field of pdfForm.getFields()) {
    const source = form.fields[field.getName()];
    if (!source || source === 'none' || !(field instanceof PDFTextField)) continue;
    const value = pdfText(formValue(source, c, claimant, new Date()));
    if (value.includes('\n')) {
      // A list goes in as several lines; a fixed small size stops the PDF blowing the first line up to fill the box.
      field.enableMultiline();
      field.setFontSize(Math.max(6, Math.min(10, Math.floor((field.acroField.getWidgets()[0]?.getRectangle().height ?? 60) / (value.split('\n').length * 1.25)))));
    }
    const max = field.getMaxLength();
    field.setText(max ? value.slice(0, max) : value);
  }
  pdfForm.updateFieldAppearances(font);
  const bytes = await doc.save();
  download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${form.name.replace(/\.pdf$/i, '')} - ${claimFileName(c).replace('Expense claim - ', '')}.pdf`);
  return true;
}
