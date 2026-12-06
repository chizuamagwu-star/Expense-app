import { useEffect, useSyncExternalStore } from 'react';
import { CityAverage, cityAveragesFromServer } from '@/domain/benchmark';
import { CheaperTip, cheaperElsewhere, productsFromSearch, recentProducts, SharedPrice, SharedProduct } from '@/domain/prices';
import { getState } from '@/state/store';
import { serverConfigured } from './config';
import { rpc } from './sharedServer';

// Small cache for what other students shared, so screens can show it without waiting each time.
type Loaded<T> = { status: 'loading' | 'ready' | 'offline'; data: T };
const cache = new Map<string, Loaded<unknown>>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function load<T>(key: string, empty: T, fetcher: () => Promise<T>): void {
  if (cache.has(key)) return;
  if (!serverConfigured()) { cache.set(key, { status: 'offline', data: empty }); notify(); return; }
  cache.set(key, { status: 'loading', data: empty });
  fetcher()
    .then((data) => cache.set(key, { status: 'ready', data }))
    .catch(() => cache.set(key, { status: 'offline', data: empty }))
    .finally(notify);
}

function useCached<T>(key: string, empty: T, fetcher: () => Promise<T>): Loaded<T> {
  useEffect(() => { load(key, empty, fetcher); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => (cache.get(key) as Loaded<T> | undefined) ?? LOADING,
    () => LOADING,
  ) as Loaded<T>;
}
const LOADING: Loaded<never[]> = { status: 'loading', data: [] };

/** City medians for a month; empty until 20+ students in that city shared it. */
export function useCityAverages(month: string, city: string): Loaded<CityAverage[]> {
  return useCached(`avg|${month}|${city}`, [] as CityAverage[], async () =>
    cityAveragesFromServer(await rpc('city_averages', { p_month: month, p_city: city })));
}

async function sharedPricesFor(productKey: string, area: string): Promise<SharedPrice[]> {
  const rows = await rpc('price_tips', { p_item_key: productKey, p_area: area });
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((r: Record<string, unknown>) =>
    typeof r?.chain === 'string' && typeof r?.reports === 'number' && typeof r?.usual_pence === 'number'
      ? [{ chain: r.chain, reports: r.reports, usualPence: r.usual_pence }] : []);
}

/** "Cheaper elsewhere" tips for things you bought in the last 30 days, biggest saving first. */
export function useCheaperTips(): Loaded<CheaperTip[]> {
  const s = getState();
  const products = recentProducts(s.expenses, new Date());
  const key = `tips|${s.profile.city}|${products.map((p) => `${p.productKey}:${p.unitPence}:${p.shop}`).join(',')}`;
  return useCached(key, [] as CheaperTip[], async () => {
    const tips = await Promise.all(products.map(async (p) => cheaperElsewhere(p, await sharedPricesFor(p.productKey, s.profile.city))));
    return tips.filter((t): t is CheaperTip => t !== null).sort((a, b) => b.savingPence - a.savingPence);
  });
}

/** Other students' prices for a typed item, by shop. Pass null to not search yet. */
export function useSharedPriceSearch(text: string | null): Loaded<SharedProduct[]> {
  const city = getState().profile.city;
  const q = (text ?? '').trim().toLowerCase().slice(0, 60);
  return useCached(q ? `search|${city}|${q}` : 'search|none', [] as SharedProduct[], async () =>
    q ? productsFromSearch(await rpc('price_search', { p_text: q, p_area: city })) : []);
}
