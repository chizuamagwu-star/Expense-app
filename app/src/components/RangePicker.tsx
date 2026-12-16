import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { calendarWeeks } from '@/domain/days';
import { dayKey, monthKey, monthOf, monthTitle, nextMonth, previousMonth } from '@/domain/month';
import { Button, Card, Muted } from '@/components/ui';
import { colours } from '@/components/theme';

/** Pick one day on a month calendar: the day you bought something. Tapping a day chooses it. */
export function DayPicker({ day, onPick, onCancel }: { day: string; onPick: (d: string) => void; onCancel: () => void }) {
  return <RangePicker from={day} to={day} single onDone={(a) => onPick(a)} onCancel={onCancel} />;
}

/** Pick a start and an end day on a month calendar. */
export function RangePicker({ from, to, single, onDone, onCancel }: { from: string; to: string; single?: boolean; onDone: (a: string, b: string) => void; onCancel: () => void }) {
  const today = dayKey(new Date());
  const [month, setMonth] = useState(monthOf(new Date(`${to}T12:00:00Z`)));
  const [a, setA] = useState<string | null>(from);
  const [b, setB] = useState<string | null>(to);
  const mk = monthKey(month);
  const key = (d: number) => `${mk}-${String(d).padStart(2, '0')}`;
  const lo = a && b ? (a < b ? a : b) : a;
  const hi = a && b ? (a < b ? b : a) : a;

  function tap(d: string) {
    if (d > today) return;
    if (single) { onDone(d, d); return; }
    if (!a || (a && b)) { setA(d); setB(null); } else setB(d);
  }

  return (
    <Card style={{ gap: 8 }}>
      <View style={st.head}>
        <Pressable accessibilityLabel="Previous month" onPress={() => setMonth(previousMonth(month))}><Text style={st.arrow}>‹</Text></Pressable>
        <Text style={st.title}>{monthTitle(month)}</Text>
        <Pressable accessibilityLabel="Next month" onPress={() => setMonth(nextMonth(month))}><Text style={st.arrow}>›</Text></Pressable>
      </View>
      <View style={st.row}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <Text key={i} style={st.weekday}>{w}</Text>)}</View>
      {calendarWeeks(month).map((week, wi) => (
        <View key={wi} style={st.row}>
          {week.map((d, i) => {
            if (!d) return <View key={i} style={st.cell} />;
            const k = key(d);
            const inRange = lo && hi && k >= lo && k <= hi;
            const end = k === lo || k === hi;
            return (
              <Pressable key={i} accessibilityLabel={k} onPress={() => tap(k)} style={[st.cell, inRange && st.inRange, end && st.end]}>
                <Text style={[st.day, end && { color: 'white' }, k > today && { opacity: 0.3 }]}>{d}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      {single ? null : (
        <>
          <Muted>{a && !b ? 'Now tap the last day.' : 'Tap the first day, then the last day.'}</Muted>
          <Button title="Show these dates" disabled={!a} onPress={() => onDone(lo!, hi ?? lo!)} />
        </>
      )}
      <Button title="Cancel" kind="plain" onPress={onCancel} />
    </Card>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { fontSize: 26, color: colours.accent, paddingHorizontal: 12 },
  title: { fontSize: 17, fontWeight: '600', color: colours.text },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', color: colours.muted, fontSize: 12 },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  inRange: { backgroundColor: colours.accentSoft },
  end: { backgroundColor: colours.accent },
  day: { fontSize: 15, color: colours.text },
});
