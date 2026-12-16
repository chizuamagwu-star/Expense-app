// Exchange rates for receipts in other currencies: the European Central Bank's daily rate for that day,
// from frankfurter.dev (free, no account). Only the currency and the date are sent.
export async function poundsPer(currency: string, day: string): Promise<number | null> {
  try {
    const r = await fetch(`https://api.frankfurter.dev/v1/${day}?base=${encodeURIComponent(currency.toUpperCase())}&symbols=GBP`);
    if (!r.ok) return null;
    const j = (await r.json()) as { rates?: { GBP?: number } };
    return typeof j.rates?.GBP === 'number' ? j.rates.GBP : null;
  } catch { return null; }
}
