import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { format, money } from '@/domain/money';
import { dayTitle } from '@/domain/month';
import { Expense } from '@/domain/types';
import { allLinesWork, openClaims, personalPence, setLineWork, setPurchaseWork, workPence } from '@/domain/work';
import { Button, Card, Muted, Title } from '@/components/ui';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/**
 * Top of a purchase: Personal | Work, and on Work which claim it's on. With sorting on (just snapped onto a claim),
 * every item is listed with Work | Mine so you can sort it straight away.
 */
export function PurchaseWork({ e, sorting, onAttachPhoto }: { e: Expense; sorting: boolean; onAttachPhoto: () => void }) {
  const state = useAppState();
  const open = openClaims(state, new Date());
  // A closed claim it's already on still shows, so you can see where it is.
  const current = e.tripId ? state.trips.find((t) => t.id === e.tripId) ?? null : null;
  const choices = [...(current && !open.some((t) => t.id === current.id) ? [current] : []), ...open];
  const set = (fn: (x: Expense) => Expense) => update((s) => ({ ...s, expenses: s.expenses.map((x) => (x.id === e.id ? fn(x) : x)) }));
  const [sortNow, setSortNow] = useState(sorting);
  const toWork = (on: boolean) => { setSortNow(on); set((x) => (on ? { ...setPurchaseWork(x, true), tripId: x.tripId ?? open[0]?.id ?? null } : { ...setPurchaseWork(x, false), tripId: null })); };

  const [choosing, setChoosing] = useState(false);
  const claimName = e.tripId ? state.trips.find((t) => t.id === e.tripId)?.name ?? 'Work claim' : 'Other work spending';
  const goTo = (id: string | null | 'personal') => {
    setChoosing(false);
    if (id === 'personal') { if (e.isWork) toWork(false); return; }
    if (!e.isWork) { setSortNow(true); set((x) => ({ ...setPurchaseWork(x, true), tripId: id })); } else set((x) => ({ ...x, tripId: id }));
  };
  const mine = e.isWork ? personalPence(e) : 0;

  return (
    <Card style={e.isWork ? { gap: 8, borderColor: WORK_BLUE, backgroundColor: '#EAF2FB' } : { gap: 8 }}>
      <View style={st.head}>
        <View style={{ flex: 1 }}>
          <Text style={st.shop} numberOfLines={1}>{merchantName(e)}</Text>
          <Muted>{dayTitle(new Date(e.occurredAt))}</Muted>
        </View>
        <Text style={st.amount}>{format(money(e.amountPence))}</Text>
      </View>
      {mine ? <Text style={st.split}>Claim {format(money(workPence(e)))} · Yours {format(money(mine))}</Text> : null}
      {e.isWork ? (!(e.photoCount ?? 0) ? (
        <Pressable accessibilityRole="button" onPress={onAttachPhoto}><Text style={st.link}>🧾 Add a receipt photo for the claim</Text></Pressable>
      ) : <Muted>🧾 Receipt photo kept for the claim{(e.photoCount ?? 0) > 1 ? ` (${e.photoCount})` : ''}</Muted>) : null}

      <Pressable accessibilityRole="button" accessibilityLabel="Change where this goes" onPress={() => setChoosing(!choosing)} style={st.goes}>
        <View style={{ flex: 1 }}>
          <Text style={st.small}>Goes to</Text>
          <Text style={st.goesText} numberOfLines={1}>{e.isWork ? `💼 Work · ${claimName}` : '👤 Personal'}</Text>
        </View>
        <Text style={st.link}>{choosing ? 'Close' : 'Change ›'}</Text>
      </Pressable>
      {choosing ? (
        <View style={st.list}>
          {[['personal', '👤 Personal', 'Counts in your own spending and limit'] as const,
            ...choices.map((t) => [t.id, `💼 ${t.name}`, 'Work claim'] as const),
            [null, '💼 Other work spending', 'Work spending not on a named claim'] as const].map(([id, label, sub]) => {
            const on = id === 'personal' ? !e.isWork : e.isWork && (e.tripId ?? null) === id;
            return (
              <Pressable key={id ?? 'other'} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => goTo(id)} style={st.opt}>
                <View style={{ flex: 1 }}>
                  <Text style={st.goesText}>{label}</Text>
                  <Muted>{sub}</Muted>
                </View>
                <Text style={[st.tick, !on && { opacity: 0 }]}>✓</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {e.isWork && !sortNow && e.items.length > 1 ? (
        <Pressable accessibilityRole="button" onPress={() => setSortNow(true)}>
          <Text style={st.link}>Work or Mine for each item ({e.items.filter((i) => i.isWork === false).length} yours) ›</Text>
        </Pressable>
      ) : null}

      {e.isWork && sortNow && e.items.length > 1 ? (
        <View style={{ gap: 6, paddingTop: 4 }}>
          <Title>Anything here yours?</Title>
          <View style={st.rowBetween}>
            <Muted>Tap Mine on anything that wasn’t for work.</Muted>
            {e.items.some((i) => i.isWork === false) ? (
              <Pressable accessibilityRole="button" onPress={() => update((s) => allLinesWork(s, e.id))}><Text style={st.link}>All work</Text></Pressable>
            ) : null}
          </View>
          {e.items.map((i) => (
            <View key={i.id} style={st.item}>
              <View style={{ flex: 1 }}>
                <Text style={st.itemText} numberOfLines={1}>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.product ?? i.name}</Text>
                {i.offPence ? <Text style={st.off}>{format(money(i.offPence))} off</Text> : null}
              </View>
              <Text style={st.price}>{format(money(i.pricePence))}</Text>
              {([[true, 'Work'], [false, 'Mine']] as const).map(([w, label]) => {
                const on = (i.isWork !== false) === w;
                return (
                  <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${i.product ?? i.name}: ${label}`} accessibilityState={{ selected: on }}
                    onPress={() => update((s) => setLineWork(s, e.id, i.id, w))} style={[st.wm, on && (w ? st.wmWork : st.wmMine)]}>
                    <Text style={[st.wmText, on && { color: 'white' }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <Button title="Done" onPress={() => (sorting ? router.back() : setSortNow(false))} />
        </View>
      ) : null}
    </Card>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  shop: { fontSize: 20, fontWeight: '700', color: colours.text },
  amount: { fontSize: 22, fontWeight: '700', color: colours.text },
  small: { fontSize: 12, color: colours.muted, fontWeight: '600' },
  goes: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line, paddingTop: 8 },
  goesText: { fontSize: 16, fontWeight: '600', color: colours.text },
  list: { backgroundColor: 'white', borderRadius: 12, borderWidth: 1, borderColor: colours.line },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colours.line },
  tick: { fontSize: 18, color: WORK_BLUE, fontWeight: '700' },
  split: { fontSize: 14, fontWeight: '600', color: colours.text },
  link: { fontSize: 15, fontWeight: '600', color: colours.accent },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  itemText: { flex: 1, fontSize: 15, color: colours.text },
  off: { fontSize: 12, color: colours.accent },
  price: { fontSize: 15, color: colours.text, width: 64, textAlign: 'right' },
  wm: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  wmWork: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  wmMine: { backgroundColor: colours.muted, borderColor: colours.muted },
  wmText: { fontSize: 13, fontWeight: '600', color: colours.text },
});
