import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { byCount, byPence, itemsIn, Period, PeriodKind, periodLabel } from '@/domain/insights';
import { format, money } from '@/domain/money';
import { Card, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colours } from '@/components/theme';
import { useAppState } from '@/state/store';
import { workOnly } from '@/domain/work';

/** Everything bought in one category over a period, most bought or most spent first. */
export default function InsightsCategory() {
  const q = useLocalSearchParams<{ name: string; kind: PeriodKind; from: string; to: string; side?: string }>();
  const period: Period = { kind: q.kind, from: q.from, to: q.to };
  const state = useAppState();
  const [sort, setSort] = useState<'count' | 'pence'>('count');
  const items = useMemo(() => itemsIn(q.side === 'work' ? workOnly(state.expenses) : state.expenses, period, q.name).sort(sort === 'count' ? byCount : byPence), [state.expenses, q.name, q.from, q.to, q.side, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = items.reduce((t, i) => t + i.pence, 0);
  return (
    <Screen>
      <Stack.Screen options={{ title: q.name }} />
      <Card>
        <Muted>{q.side === 'work' ? '💼 Work · ' : ''}{categoryIcons[q.name] ?? ''} {q.name} · {periodLabel(period)}</Muted>
        <Title>{items.length} different {items.length === 1 ? 'item' : 'items'} · {format(money(total))}</Title>
      </Card>
      <View style={st.switch}>
        {([['count', 'Most bought'], ['pence', 'Most spent']] as const).map(([k, label]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: sort === k }} onPress={() => setSort(k)} style={[st.opt, sort === k && st.optOn]}>
            <Text style={[st.optText, sort === k && { color: 'white' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {items.length ? (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {items.map((i, n) => (
            <View key={i.key} style={[st.row, n > 0 && st.line]}>
              <Text style={st.rank}>{n + 1}</Text>
              <Text style={[st.name, { flex: 1 }]} numberOfLines={2}>{i.name}</Text>
              <Muted>×{i.count}</Muted>
              <Text style={[st.name, { width: 72, textAlign: 'right' }]}>{format(money(i.pence))}</Text>
            </View>
          ))}
        </Card>
      ) : <Card><Muted>No items here yet. Snap receipts, or open a purchase and add what you bought.</Muted></Card>}
      <Muted>Items come from your receipts and what you typed in. Purchases with only a total (like TfL or a card tap) aren’t listed as items.</Muted>
    </Screen>
  );
}

const st = StyleSheet.create({
  switch: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colours.accent, backgroundColor: colours.card },
  optOn: { backgroundColor: colours.accent },
  optText: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  rank: { width: 22, color: colours.muted, fontSize: 14, fontWeight: '600' },
  name: { fontSize: 15, color: colours.text },
});
