import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { calendarWeeks, cellAmount } from '@/domain/days';
import { format, money } from '@/domain/money';
import { dayKey, Month, monthKey } from '@/domain/month';
import { Expense } from '@/domain/types';
import { categoryIcons, colours } from './theme';
import { Muted } from './ui';

/** One purchase in a list. Tap to change or delete it. */
export function ExpenseRow({ e, first }: { e: Expense; first?: boolean }) {
  const what = e.items.length === 1 ? e.items[0].name : e.items.length > 1 ? `${e.items.length} items` : e.note;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/expense/[id]', params: { id: e.id } })} style={[st.row, !first && st.line]}>
      <Text style={st.icon}>{categoryIcons[e.category ?? 'Other'] ?? '•'}</Text>
      <View style={{ flex: 1 }}>
        <Text style={st.name} numberOfLines={1}>{e.merchant ?? (e.merchantRaw || 'Purchase')}</Text>
        <Muted>{[what, e.category, e.isWork ? 'Work' : null].filter(Boolean).join(' · ')}</Muted>
      </View>
      <Text style={st.amount}>{format(money(e.amountPence))}</Text>
      <Text style={st.chevron}>›</Text>
    </Pressable>
  );
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A plain month calendar with what was spent under each day. */
export function SpendingCalendar({ month, totals, selected, onSelect, today }: {
  month: Month; totals: Map<number, number>; selected: number | null; onSelect: (day: number) => void; today: string;
}) {
  const prefix = monthKey(month);
  return (
    <View>
      <View style={st.week}>{WEEKDAYS.map((d, i) => <Text key={i} style={st.weekday}>{d}</Text>)}</View>
      {calendarWeeks(month).map((week, w) => (
        <View key={w} style={st.week}>
          {week.map((day, i) => {
            if (day === null) return <View key={i} style={st.cell} />;
            const pence = totals.get(day);
            const isToday = `${prefix}-${String(day).padStart(2, '0')}` === today;
            const isSel = selected === day;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${day}${pence ? `, ${format(money(pence))} spent` : ''}`}
                onPress={() => onSelect(day)} style={[st.cell, isSel && st.cellSelected, isToday && !isSel && st.cellToday]}>
                <Text style={[st.day, isSel && { color: 'white' }]}>{day}</Text>
                <Text style={[st.cellAmount, isSel && { color: 'white' }]} numberOfLines={1} adjustsFontSizeToFit>{pence ? cellAmount(pence) : ' '}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export const todayKey = () => dayKey(new Date());

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  icon: { fontSize: 20, width: 28, textAlign: 'center' },
  name: { fontSize: 16, fontWeight: '600', color: colours.text },
  amount: { fontSize: 16, fontWeight: '600', color: colours.text },
  chevron: { fontSize: 20, color: colours.muted },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, color: colours.muted, paddingBottom: 4 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 10, minHeight: 46 },
  cellSelected: { backgroundColor: colours.accent },
  cellToday: { borderWidth: 1, borderColor: colours.accent },
  day: { fontSize: 15, fontWeight: '600', color: colours.text },
  cellAmount: { fontSize: 10.5, color: colours.muted, marginTop: 2, paddingHorizontal: 1 },
});
