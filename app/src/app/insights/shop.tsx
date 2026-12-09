import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { allPurchasesAt, Period, PeriodKind, periodLabel, purchasesAt, shopStats } from '@/domain/insights';
import { format, money } from '@/domain/money';
import { Bar, Card, Label, Muted, Screen } from '@/components/ui';
import { ExpenseRow } from '@/components/Spending';
import { categoryIcons, colourFor, colours } from '@/components/theme';
import { useAppState } from '@/state/store';

/** One shop at a glance (TfL, Sainsbury's, Apple Store…): purchases, total, average, categories, then every purchase. */
export default function ShopScreen() {
  const q = useLocalSearchParams<{ name: string; kind?: PeriodKind; from?: string; to?: string }>();
  const period: Period | null = q.kind && q.from && q.to ? { kind: q.kind, from: q.from, to: q.to } : null;
  const [allTime, setAllTime] = useState(!period);
  const state = useAppState();
  const list = useMemo(() => (allTime || !period ? allPurchasesAt(state.expenses, q.name) : purchasesAt(state.expenses, period, q.name)),
    [state.expenses, q.name, q.from, q.to, allTime]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = shopStats(list);
  return (
    <Screen>
      <Stack.Screen options={{ title: q.name }} />
      {period ? (
        <View style={st.switch}>
          {([[false, periodLabel(period)], [true, 'All time']] as const).map(([all, label]) => (
            <Pressable key={String(all)} accessibilityRole="tab" accessibilityState={{ selected: allTime === all }} onPress={() => setAllTime(all)} style={[st.opt, allTime === all && st.optOn]}>
              <Text style={[st.optText, allTime === all && { color: 'white' }]} numberOfLines={1}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={st.tiles}>
        <Card style={st.tile}><Muted>Purchases</Muted><Text style={st.big}>{s.count}</Text></Card>
        <Card style={st.tile}><Muted>Average</Muted><Text style={st.big}>{format(money(s.averagePence))}</Text></Card>
        <Card style={st.tile}><Muted>Total</Muted><Text style={st.big}>{format(money(s.totalPence))}</Text></Card>
      </View>
      {s.categories.length ? (
        <>
          <Label>Category</Label>
          <Card style={{ gap: 10 }}>
            {s.categories.map((c) => (
              <View key={c.category} style={{ gap: 5 }}>
                <View style={st.rowTop}>
                  <Text style={st.name}>{categoryIcons[c.category] ?? '•'} {c.category}</Text>
                  <Text style={st.name}>{s.categories.length > 1 ? `${Math.round(c.share * 100)}% · ` : ''}{format(money(c.pence))}</Text>
                </View>
                {s.categories.length > 1 ? <Bar fraction={c.share} colour={colourFor(c.category)} /> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Label>Purchases</Label>
      {list.length ? (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {list.map((e, i) => <ExpenseRow key={e.id} e={e} first={i === 0} />)}
        </Card>
      ) : <Card><Muted>No purchases here in this period.</Muted></Card>}
      <Muted>Work purchases you claim back aren’t counted here, only what you paid yourself.</Muted>
    </Screen>
  );
}

const st = StyleSheet.create({
  switch: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 6, borderRadius: 10, borderWidth: 1, borderColor: colours.accent, backgroundColor: colours.card },
  optOn: { backgroundColor: colours.accent },
  optText: { color: colours.accent, fontWeight: '600', fontSize: 14 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, gap: 2, paddingHorizontal: 10 },
  big: { fontSize: 19, fontWeight: '700', color: colours.text },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  name: { fontSize: 15, color: colours.text },
});
