// Phone app: until the PDF module is added for the app store build, the claim is shared as text
// (and the spreadsheet as CSV text). The website makes the full PDF with receipt photos.
import { Share } from 'react-native';

const plain = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<(br|\/tr|\/p|\/h1|\/h2|\/div)>/g, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim();

export async function openClaimPdf(html: string): Promise<boolean> {
  try { await Share.share({ message: plain(html) }); return true; } catch { return false; }
}

export async function downloadClaimCsv(name: string, csv: string): Promise<boolean> {
  try { await Share.share({ title: name, message: csv }); return true; } catch { return false; }
}
