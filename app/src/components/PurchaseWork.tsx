import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { format, money } from '@/domain/money';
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

  return (
    <Card style={e.isWork ? { gap: 8, borderColor: WORK_BLUE, backgroundColor: '#EAF2FB' } : { gap: 8 }}>
      <View style={st.seg} accessibilityRole="tablist">
        {([[false, '👤 Personal'], [true, '💼 Work']] as const).map(([w, label]) => {
          const on = e.isWork === w;
          return (
            <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { if (!on) toWork(w); }}
              style={[st.segOpt, on && { backgroundColor: w ? WORK_BLUE : colours.accent }]}>
              <Text style={[st.segText, on && { color: 'white' }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {e.isWork ? (
        <>
          <Muted>On which claim?</Muted>
          <View style={st.chips}>
            {[...choices.map((t) => [t.id, t.name] as const), [null, 'Other work spending'] as const].map(([id, name]) => {
              const on = (e.tripId ?? null) === id;
              return (
                <Pressable key={id ?? 'other'} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => set((x) => ({ ...x, tripId: id }))} style={[st.chip, on && st.chipOn]}>
                  <Text style={[st.chipText, on && { color: 'white' }]}>{name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={st.split}>Claim {format(money(workPence(e)))} · Yours {format(money(personalPence(e)))} · Receipt total {format(money(e.amountPence))}</Text>
          {!(e.photoCount ?? 0) ? (
            <Pressable accessibilityRole="button" onPress={onAttachPhoto}><Text style={st.link}>🧾 Add a receipt photo for the claim</Text></Pressable>
          ) : <Muted>🧾 Receipt photo kept for the claim{(e.photoCount ?? 0) > 1 ? ` (${e.photoCount})` : ''}</Muted>}
        </>
      ) : <Muted>Counts in your own spending and limit.</Muted>}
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
  seg: { flexDirection: 'row', backgroundColor: colours.line, borderRadius: 12, padding: 3, gap: 3 },
  segOpt: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
  segText: { fontSize: 15, fontWeight: '700', color: colours.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: WORK_BLUE, backgroundColor: 'white' },
  chipOn: { backgroundColor: WORK_BLUE },
  chipText: { fontSize: 13, fontWeight: '600', color: WORK_BLUE },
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
