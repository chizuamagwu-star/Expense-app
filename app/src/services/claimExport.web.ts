// Website: the claim opens as a printable page. "Save as PDF" (or Share on iPhone) in the print screen makes the PDF.
export async function openClaimPdf(html: string): Promise<boolean> {
  const w = window.open('', '_blank');
  if (!w) {
    // Pop-ups blocked: download the page instead; it opens and prints the same way.
    downloadFile('claim.html', html, 'text/html');
    return true;
  }
  w.document.open(); w.document.write(html); w.document.close();
  w.onload = () => setTimeout(() => w.print(), 300);
  setTimeout(() => { try { w.print(); } catch { /* closed */ } }, 1200);
  return true;
}

export async function downloadClaimCsv(name: string, csv: string): Promise<boolean> {
  downloadFile(`${name.replace(/[^\p{L}\p{N} -]+/gu, '').trim() || 'claim'}.csv`, csv, 'text/csv');
  return true;
}

function downloadFile(file: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
