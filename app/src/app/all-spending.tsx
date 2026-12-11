import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { groupByDay, searchExpenses } from '@/domain/days';
import { format, money } from '@/domain/money';
import { dayTitle } from '@/domain/month';
import { CATEGORIES } from '@/domain/types';
import { ExpenseRow } from '@/components/Spending';
import { Card, Field, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colours } from '@/components/theme';
import { useAppState } from '@/state/store';

/** Everything you've spent, newest first, with search and category filters. */
export default function AllSpending() {
  const state = useAppState();
  const [text, setText] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const days = useMemo(() => groupByDay(searchExpenses(state.expenses, { text, category })), [state.expenses, text, category]);
  const total = days.reduce((t, d) => t + d.totalPence, 0);

  const count = days.reduce((n, d) => n + d.expenses.length, 0);
  return (
    <Screen>
      <Field label="" placeholder="Search a shop or item, e.g. Tesco or milk" value={text} onChangeText={setText} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
        <Pressable onPress={() => setCategory(null)} style={[st.chip, category === null && st.chipOn]}>
          <Text style={[st.chipText, category === null && { color: 'white' }]}>All</Text>
        </Pressable>
        {CATEGORIES.map((c) => (
          <Pressable key={c} onPress={() => setCategory(category === c ? null : c)} style={[st.chip, category === c && st.chipOn]}>
            <Text style={[st.chipText, category === c && { color: 'white' }]}>{categoryIcons[c]} {c}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {count ? <Muted>{count} {count === 1 ? 'purchase' : 'purchases'} · {format(money(total))}</Muted> : null}
      {days.length === 0 ? <Card><Muted>{text || category ? 'Nothing matches that.' : 'Nothing spent yet. Add a purchase or snap a receipt.'}</Muted></Card> : null}
      {days.map((d) => (
        <View key={d.day} style={{ gap: 6 }}>
          <View style={st.dayHead}>
            <Title>{dayTitle(new Date(`${d.day}T12:00:00`))}</Title>
            <Muted>{format(money(d.totalPence))}</Muted>
          </View>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {d.expenses.map((e, i) => <ExpenseRow key={e.id} e={e} first={i === 0} />)}
          </Card>
        </View>
      ))}
    </Screen>
  );
}

const st = StyleSheet.create({
  chips: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 },
});
