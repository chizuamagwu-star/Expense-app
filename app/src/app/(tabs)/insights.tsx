import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { customPeriod, insights, Period, PeriodKind, periodFor, periodLabel, periodParams, shiftPeriod, startPeriod } from '@/domain/insights';
import { format, money } from '@/domain/money';
import { dayKey } from '@/domain/month';
import { Card, Label, Muted, Screen, Title } from '@/components/ui';
import { RangePicker } from '@/components/RangePicker';
import { SpendingBars, SpendingRing } from '@/components/Charts';
import { useShopSheet } from '@/components/ShopSheet';
import { colours } from '@/components/theme';
import { useAppState } from '@/state/store';
import { SideSwitch, WORK_BLUE } from '@/components/SideSwitch';
import { workInsights, workOnly } from '@/domain/work';
import { Community } from '@/components/Community';

const KINDS: [PeriodKind, string][] = [['week', 'Week'], ['month', 'Month'], ['quarter', '3 months'], ['year', 'Year'], ['custom', 'Custom']];
const CAPTION: Record<PeriodKind, string> = { week: 'this week', month: 'this month', quarter: 'in 3 months', year: 'this year', custom: 'in these dates' };
const PREV: Record<PeriodKind, string> = { week: 'last week', month: 'last month', quarter: 'the 3 months before', year: 'last year', custom: 'the same length before' };



export default function InsightsScreen() {
  const state = useAppState();
  const { week, month } = useLocalSearchParams<{ week?: string; month?: string }>();
  const [period, setPeriod] = useState<Period>(() => startPeriod(dayKey(new Date()), week, month));
  // Tapping the Monday notification (or "See where it went") while Insights is already open still jumps there.
  const [seen, setSeen] = useState(`${week}|${month}`);
  if (`${week}|${month}` !== seen) { setSeen(`${week}|${month}`); if (week || month) setPeriod(startPeriod(dayKey(new Date()), week, month)); }
  const [picking, setPicking] = useState(false);
  const openShop = useShopSheet();
  const work = state.view === 'work';
  // The Work side reuses the same sums on just the claimed part of each purchase.
  const r = useMemo(() => insights(work ? workOnly(state.expenses) : state.expenses, period), [state.expenses, period, work]);
  const w = useMemo(() => (work ? workInsights(state, period.from, period.to, new Date()) : null), [state, period, work]);
  const today = dayKey(new Date());
  const canGoForward = shiftPeriod(period, 1).from <= today;
  const diff = r.totalPence - r.previousPence;

  function choose(kind: PeriodKind) {
    if (kind === 'custom') { setPicking(true); return; }
    setPicking(false);
    setPeriod(periodFor(kind, today));
  }

  return (
    <Screen>
      <SideSwitch />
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
        <Muted>{work ? 'Work spending' : 'You spent'}</Muted>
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
      </Card>

      {w && w.totalPence !== 0 ? (
        <Card style={{ gap: 6, borderColor: WORK_BLUE }}>
          <View style={st.rowTop}>
            <View><Muted>Still owed to you</Muted><Text style={[st.big, { color: WORK_BLUE }]}>{format(money(w.owedPence))}</Text></View>
            <View style={{ alignItems: 'flex-end' }}><Muted>Paid back</Muted><Text style={st.big}>{format(money(w.paidBackPence))}</Text></View>
          </View>
          {w.trips.map((t) => (
            <Pressable key={t.key} accessibilityRole="button" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: t.key } })} style={[st.row, st.line]}>
              <Text style={[st.name, { flex: 1 }]}>💼 {t.name}</Text>
              <Text style={st.name}>{format(money(t.pence))} ›</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}

      {r.totalPence === 0 && r.purchases === 0 ? <Card><Muted>{work ? 'No work spending in this period.' : 'Nothing spent in this period yet.'}</Muted></Card> : (
        <>
          <Label>Where it went</Label>
          <Card>
            <SpendingRing totalPence={r.totalPence} caption={CAPTION[period.kind]} slices={r.categories}
              onPick={(name) => router.push({ pathname: '/insights/category', params: { name, ...periodParams(period), ...(work ? { side: 'work' } : {}) } })} />
          </Card>

          {work ? null : (
            <>
              <Label>Spending over time</Label>
              <Card>
                <SpendingBars key={`${period.from}-${period.kind}`} bars={r.bars} />
              </Card>
            </>
          )}

          <Label>Top shops</Label>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {r.shops.slice(0, 5).map((s, n) => (
              <Pressable key={s.name} accessibilityRole="button" disabled={work} onPress={() => openShop(s.name)} style={[st.row, n > 0 && st.line]}>
                <View style={{ flex: 1 }}><Text style={st.name}>{s.name}</Text><Muted>{s.count} {s.count === 1 ? 'visit' : 'visits'}</Muted></View>
                <Text style={st.name}>{format(money(s.pence))}{work ? '' : ' ›'}</Text>
              </Pressable>
            ))}
          </Card>

          <Label>{work ? 'Items claimed' : 'Most bought'}</Label>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {r.items.length ? r.items.slice(0, 5).map((i, n) => (
              <View key={i.key} style={[st.row, n > 0 && st.line]}>
                <Text style={[st.name, { flex: 1 }]} numberOfLines={1}>{i.name}</Text>
                <Muted>×{i.count}</Muted>
                <Text style={[st.name, { width: 70, textAlign: 'right' }]}>{format(money(i.pence))}</Text>
              </View>
            )) : <View style={st.row}><Muted>No items yet. Snap receipts or type what you bought to see them here.</Muted></View>}
          </Card>
          <Muted>{work ? 'Only the work part of each purchase is counted. Items you marked Mine stay in Personal.' : 'Items come from your receipts and what you typed in. Card taps and TfL show as totals unless you add what you bought.'}</Muted>
        </>
      )}
      {work ? null : <Community month={{ year: Number(period.to.slice(0, 4)), month: Number(period.to.slice(5, 7)) }} />}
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
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, color: colours.text },
  big: { fontSize: 22, fontWeight: '700', color: colours.text },
});
