/**
 * Turns a photo into text or an item name. Reading photos needs an AI vision
 * service; until one is connected this returns null and the user types the details.
 */
export type PhotoKind = 'receipt' | 'till-screen' | 'item-photo';
export type PhotoReading = { text?: string; itemName?: string };

export interface ReceiptReader {
  read(uri: string, kind: PhotoKind): Promise<PhotoReading | null>;
}

export const noReader: ReceiptReader = { read: async () => null };
export let receiptReader: ReceiptReader = noReader;
export const setReceiptReader = (r: ReceiptReader) => { receiptReader = r; };
