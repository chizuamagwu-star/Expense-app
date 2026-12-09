import { router } from 'expo-router';
import { createContext, ReactNode, useContext, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { allPurchasesAt, shopStats } from '@/domain/insights';
import { format, money } from '@/domain/money';
import { dayKey, dayLabel } from '@/domain/month';
import { Muted } from '@/components/ui';
import { categoryIcons, colourFor, colours } from '@/components/theme';
import { useAppState } from '@/state/store';

// Tap a shop name anywhere (TfL, Sainsbury's, Apple Store) and this slides up over the screen you're on.
const Ctx = createContext<(shop: string) => void>(() => undefined);
export const useShopSheet = () => useContext(Ctx);

export function ShopSheetProvider({ children }: { children: ReactNode }) {
  const [shop, setShop] = useState<string | null>(null);
  return (
    <Ctx.Provider value={setShop}>
      {children}
      <Modal visible={shop !== null} transparent animationType="slide" onRequestClose={() => setShop(null)}>
        <Pressable accessibilityLabel="Close" style={st.backdrop} onPress={() => setShop(null)} />
        {shop ? <Sheet shop={shop} close={() => setShop(null)} /> : null}
      </Modal>
    </Ctx.Provider>
  );
}

function Sheet({ shop, close }: { shop: string; close: () => void }) {
  const state = useAppState();
  const [allTime, setAllTime] = useState(false);
  const all = useMemo(() => allPurchasesAt(state.expenses, shop), [state.expenses, shop]);
  const month = dayKey(new Date()).slice(0, 7);
  const list = allTime ? all : all.filter((e) => dayKey(new Date(e.occurredAt)).startsWith(month));
  const s = shopStats(list);
  const now = new Date();
  return (
    <View style={st.sheet}>
      <View style={st.handle} />
      <View style={st.head}>
        <Text style={st.title}>{shop}</Text>
        <Pressable accessibilityRole="button" onPress={close} hitSlop={10}><Text style={st.close}>Done</Text></Pressable>
      </View>
      <View style={st.chips}>
        {shopStats(all).categories.map((c) => (
          <View key={c.category} style={[st.chip, { borderColor: colourFor(c.category) }]}>
            <Text style={st.chipText}>{categoryIcons[c.category] ?? '•'} {c.category}</Text>
          </View>
        ))}
      </View>
      <View style={st.switch}>
        {([[false, 'This month'], [true, 'All time']] as const).map(([a, label]) => (
          <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: allTime === a }} onPress={() => setAllTime(a)} style={[st.opt, allTime === a && st.optOn]}>
            <Text style={[st.optText, allTime === a && { color: 'white' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={st.tiles}>
        <View style={st.tile}><Muted>Purchases</Muted><Text style={st.big}>{s.count}</Text></View>
        <View style={st.tile}><Muted>Average</Muted><Text style={st.big}>{format(money(s.averagePence))}</Text></View>
        <View style={st.tile}><Muted>Total</Muted><Text style={st.big}>{format(money(s.totalPence))}</Text></View>
      </View>
      {list.slice(0, 3).map((e) => (
        <Pressable key={e.id} accessibilityRole="button" onPress={() => { close(); router.push({ pathname: '/expense/[id]', params: { id: e.id } }); }} style={st.row}>
          <Text style={st.rowText}>{dayLabel(dayKey(new Date(e.occurredAt)), now)}</Text>
          <Text style={st.rowText}>{format(money(e.amountPence))} ›</Text>
        </Pressable>
      ))}
      {!list.length ? <Muted>Nothing here this month yet.</Muted> : null}
      {all.length > 3 ? (
        <Pressable accessibilityRole="link" onPress={() => { close(); router.push({ pathname: '/insights/shop', params: { name: shop } }); }}>
          <Text style={st.link}>See all {all.length} purchases at {shop} ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The quiet line under a shop on a purchase: "3rd visit · avg £8.40 · £25.20 in all". */
export function ShopLine({ e, visit }: { e: { merchant: string | null } & Parameters<typeof merchantName>[0]; visit: number }) {
  const state = useAppState();
  const open = useShopSheet();
  const s = shopStats(allPurchasesAt(state.expenses, merchantName(e)));
  if (!e.merchant || s.count === 0) return null;
  const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
  return (
    <Pressable accessibilityRole="button" onPress={() => open(merchantName(e))}>
      <Text style={st.line}>{visit > 0 ? `${nth(visit)} visit · ` : ''}avg {format(money(s.averagePence))} · {format(money(s.totalPence))} in all ›</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { backgroundColor: colours.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: 34, gap: 12 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colours.line },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: colours.text },
  close: { color: colours.accent, fontWeight: '600', fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 13, color: colours.text },
  switch: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colours.accent },
  optOn: { backgroundColor: colours.accent },
  optText: { color: colours.accent, fontWeight: '600', fontSize: 14 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, gap: 2, padding: 10, borderRadius: 10, backgroundColor: colours.bg ?? '#f4f3ef' },
  big: { fontSize: 18, fontWeight: '700', color: colours.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  rowText: { fontSize: 15, color: colours.text },
  link: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  line: { color: colours.accent, fontSize: 13, fontWeight: '600', paddingTop: 2 },
});
