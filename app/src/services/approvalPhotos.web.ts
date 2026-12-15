// Website: receipt photos for the approver, made smaller first (longest side 1600px, JPEG) so they send quickly.
import { Claim } from '@/domain/work';
import { getPhotos } from './photos';

async function shrink(dataUrl: string): Promise<string | null> {
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.75);
  } catch { return null; }
}

export async function approvalPhotos(c: Claim): Promise<{ line: number; dataUrl: string }[]> {
  const all = await getPhotos(c.lines.map((l) => l.expense.id));
  const out: { line: number; dataUrl: string }[] = [];
  for (let i = 0; i < c.lines.length && out.length < 30; i++) {
    for (const src of all[c.lines[i].expense.id] ?? []) {
      const small = await shrink(src);
      if (small) out.push({ line: i, dataUrl: small });
    }
  }
  return out;
}
