import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { customPeriod, insights, Period, PeriodKind, periodFor, periodLabel, shiftPeriod, startPeriod } from '@/domain/insights';
import { format, money } from '@/domain/money';
import { dayKey } from '@/domain/month';
import { Bar, Card, Label, Muted, Screen, Title } from '@/components/ui';
import { RangePicker } from '@/components/RangePicker';
import { categoryIcons, colourFor, colours } from '@/components/theme';
import { useAppState } from '@/state/store';

const KINDS: [PeriodKind, string][] = [['week', 'Week'], ['month', 'Month'], ['quarter', '3 months'], ['year', 'Year'], ['custom', 'Custom']];
const PREV: Record<PeriodKind, string> = { week: 'last week', month: 'last month', quarter: 'the 3 months before', year: 'last year', custom: 'the same length before' };

export const periodParams = (p: Period) => ({ kind: p.kind, from: p.from, to: p.to });

export default function InsightsScreen() {
  const state = useAppState();
  const { week } = useLocalSearchParams<{ week?: string }>();
  const [period, setPeriod] = useState<Period>(() => startPeriod(dayKey(new Date()), week));
  // Tapping the Monday notification while Insights is already open still jumps to last week.
  const [seenWeek, setSeenWeek] = useState(week);
  if (week !== seenWeek) { setSeenWeek(week); if (week) setPeriod(startPeriod(dayKey(new Date()), week)); }
  const [picking, setPicking] = useState(false);
  const r = useMemo(() => insights(state.expenses, period), [state.expenses, period]);
  const today = dayKey(new Date());
  const canGoForward = shiftPeriod(period, 1).from <= today;
  const diff = r.totalPence - r.previousPence;
  const maxBar = Math.max(...r.bars.map((b) => b.pence), 1);

  function choose(kind: PeriodKind) {
    if (kind === 'custom') { setPicking(true); return; }
    setPicking(false);
    setPeriod(periodFor(kind, today));
  }

  return (
    <Screen>
      <View style={st.kinds}>
        {KINDS.map(([k, label]) => {
          const on = period.kind === k;
          return (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => choose(k)} style={[st.kind, on && st.kindOn]}>
              <Text style={[st.kindText, on && { color: 'white' }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {picking ? (
        <RangePicker from={period.from} to={period.to > today ? today : period.to} onCancel={() => setPicking(false)}
          onDone={(a, b) => { setPeriod(customPeriod(a, b)); setPicking(false); }} />
      ) : null}
      <View style={st.nav}>
        <Pressable accessibilityLabel="Earlier" onPress={() => setPeriod(shiftPeriod(period, -1))}><Text style={st.arrow}>‹</Text></Pressable>
        <Title>{periodLabel(period)}</Title>
        <Pressable accessibilityLabel="Later" disabled={!canGoForward} onPress={() => setPeriod(shiftPeriod(period, 1))}>
          <Text style={[st.arrow, !canGoForward && { opacity: 0.25 }]}>›</Text>
        </Pressable>
      </View>

      <Card style={{ gap: 4 }}>
        <Muted>You spent</Muted>
        <Text style={st.total}>{format(money(r.totalPence))}</Text>
        <Muted>
          {r.purchases} {r.purchases === 1 ? 'purchase' : 'purchases'}
          {r.previousPence > 0 && diff !== 0 ? ` · ${format(money(Math.abs(diff)))} ${diff > 0 ? 'more' : 'less'} than ${PREV[period.kind]}` : ''}
          {r.previousPence > 0 && diff === 0 ? ` · the same as ${PREV[period.kind]}` : ''}
        </Muted>
        {r.changes.length ? (
          <View style={{ gap: 2, paddingTop: 6 }}>
            {r.changes.map((c) => (
              <Text key={c.category} style={[st.change, { color: c.deltaPence > 0 ? colours.warn : colours.accent }]}>
                {c.deltaPence > 0 ? '▲' : '▼'} {c.category} is {c.deltaPence > 0 ? 'up' : 'down'} {format(money(Math.abs(c.deltaPence)))} on {PREV[period.kind]}
              </Text>
            ))}
          </View>
        ) : null}
        {r.bars.length > 1 ? (
          <View style={st.chart} accessibilityLabel="Spending over time">
            {r.bars.map((b) => (
              <View key={b.from} style={st.barCol}>
                <View style={[st.barFill, { height: `${Math.max((b.pence / maxBar) * 100, b.pence > 0 ? 3 : 0)}%` }]} />
              </View>
            ))}
          </View>
        ) : null}
        {period.kind === 'week' ? (
          <View style={st.barLabels}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <Text key={d} style={st.weekday}>{d}</Text>)}
          </View>
        ) : r.bars.length > 1 ? (
          <View style={st.barLabels}>
            <Muted>{r.bars[0].label}</Muted>
            <Muted>{r.bars[r.bars.length - 1].label}</Muted>
          </View>
        ) : null}
      </Card>

      {r.totalPence === 0 && r.purchases === 0 ? <Card><Muted>Nothing spent in this period yet.</Muted></Card> : (
        <>
          <Label>Where it went</Label>
          <Card style={{ gap: 12 }}>
            {r.categories.map((c) => (
              <Pressable key={c.category} accessibilityRole="button" onPress={() => router.push({ pathname: '/insights/category', params: { name: c.category, ...periodParams(period) } })}>
                <View style={st.rowTop}>
                  <Text style={st.name}>{categoryIcons[c.category] ?? '•'} {c.category}</Text>
                  <Text style={st.name}>{Math.round(c.share * 100)}% · {format(money(c.pence))} ›</Text>
                </View>
                <Bar fraction={c.share} colour={colourFor(c.category)} />
              </Pressable>
            ))}
          </Card>

          <Label>Top shops</Label>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {r.shops.slice(0, 5).map((s, n) => (
              <Pressable key={s.name} accessibilityRole="button" onPress={() => router.push({ pathname: '/insights/shop', params: { name: s.name, ...periodParams(period) } })} style={[st.row, n > 0 && st.line]}>
                <View style={{ flex: 1 }}><Text style={st.name}>{s.name}</Text><Muted>{s.count} {s.count === 1 ? 'visit' : 'visits'}</Muted></View>
                <Text style={st.name}>{format(money(s.pence))} ›</Text>
              </Pressable>
            ))}
          </Card>

          <Label>Most bought</Label>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {r.items.length ? r.items.slice(0, 5).map((i, n) => (
              <View key={i.key} style={[st.row, n > 0 && st.line]}>
                <Text style={[st.name, { flex: 1 }]} numberOfLines={1}>{i.name}</Text>
                <Muted>×{i.count}</Muted>
                <Text style={[st.name, { width: 70, textAlign: 'right' }]}>{format(money(i.pence))}</Text>
              </View>
            )) : <View style={st.row}><Muted>No items yet. Snap receipts or type what you bought to see them here.</Muted></View>}
          </Card>
          <Muted>Items come from your receipts and what you typed in. Card taps and TfL show as totals unless you add what you bought.</Muted>
        </>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  kind: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  kindOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  kindText: { fontSize: 14, color: colours.text, fontWeight: '600' },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 12 },
  total: { fontSize: 34, fontWeight: '700', color: colours.text },
  change: { fontSize: 14, fontWeight: '600' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 90, gap: 2, marginTop: 12 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barFill: { backgroundColor: colours.accent, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 2 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, color: colours.muted },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, color: colours.text },
});
