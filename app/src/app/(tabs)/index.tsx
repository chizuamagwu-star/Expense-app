import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { categoryGroups } from '@/domain/breakdown';
import { expensesIn, limitStatus, limitTone, limitWarning, overallBudget, percentLeft, spentIn } from '@/domain/limit';
import { categoriesIn, dailyTotals, expensesOn } from '@/domain/days';
import { CheckInCard } from '@/components/CheckInCard';
import { WorkBanner } from '@/components/WorkBanner';
import { ExpenseRow, SpendingCalendar, todayKey } from '@/components/Spending';
import { format, money } from '@/domain/money';
import { compareMonths, dayTitle, monthKey, monthOf, ukDateParts, monthTitle, nextMonth, previousMonth } from '@/domain/month';
import { Bar, Button, Card, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colourFor, colours } from '@/components/theme';
import { dismissPopup, update, useAppState, useLimitPopup } from '@/state/store';
import { SideSwitch } from '@/components/SideSwitch';
import { WorkSpace } from '@/components/WorkSpace';
import { compareWithCity, Comparison } from '@/domain/benchmark';
import { useCheaperTips, useCityAverages } from '@/services/community';

export default function SpendingScreen() {
  const { view } = useAppState();
  const { side } = useLocalSearchParams<{ side?: string }>();
  // Opened from a trip-day reminder: go to the Work side.
  useEffect(() => { if (side === 'work') update((s) => ({ ...s, view: 'work' })); }, [side]);
  if (view === 'work') return <Screen><SideSwitch /><WorkSpace /></Screen>;
  return <PersonalSpending />;
}

function PersonalSpending() {
  const state = useAppState();
  const now = new Date();
  const [month, setMonth] = useState(monthOf(now));
  const isCurrent = compareMonths(month, monthOf(now)) === 0;

  const groups = useMemo(() => categoryGroups(expensesIn(state.expenses, month)), [state.expenses, month]);
  const spent = spentIn(state.expenses, month);
  const budget = overallBudget(state.budgets, month);
  const status = budget ? limitStatus(money(budget.limitPence), spent, month, now) : null;
  const warning = status && isCurrent ? limitWarning(status, ukDateParts(now).day) : null;

  const popup = useLimitPopup();
  const tone = status ? limitTone(status.fraction) : 'ok';
  const toneColour = tone === 'red' ? colours.danger : tone === 'amber' ? colours.amber : colours.accent;
  const toneBg = tone === 'red' ? colours.dangerSoft : tone === 'amber' ? colours.amberSoft : colours.card;

  const totals = useMemo(() => dailyTotals(state.expenses, month), [state.expenses, month]);
  const [picked, setPicked] = useState<{ month: string; day: number } | null>(null);
  const selectedDay = picked && picked.month === monthKey(month) ? picked.day : null;
  const dayString = selectedDay ? `${monthKey(month)}-${String(selectedDay).padStart(2, '0')}` : null;
  const dayExpenses = useMemo(() => (dayString ? expensesOn(state.expenses, dayString) : []), [state.expenses, dayString]);
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  const dayCategories = categoriesIn(dayExpenses);
  const activeFilter = dayCategories.some((c) => c.category === dayFilter) ? dayFilter : null;
  const shownDay = activeFilter ? dayExpenses.filter((e) => (e.category ?? 'Other') === activeFilter) : dayExpenses;

  // Compare with last month's city figures while this month is still running (full months only).
  const avgMonth = isCurrent ? previousMonth(month) : month;
  const city = state.profile.city || 'London';
  const averages = useCityAverages(monthKey(avgMonth), city);
  const comparisons = useMemo(() => compareWithCity(groups.map((g) => ({ name: g.name, pence: g.pence })), averages.data, !isCurrent), [groups, averages.data, isCurrent]);
  const tips = useCheaperTips();

  return (
    <Screen>
      <SideSwitch />
      <Modal visible={popup !== null} transparent animationType="fade" onRequestClose={dismissPopup}>
        <View style={st.backdrop}>
          <Card style={st.popup}>
            <Title>{popup?.title}</Title>
            <Muted>{popup?.body}</Muted>
            <Button title="OK" onPress={dismissPopup} />
          </Card>
        </View>
      </Modal>
      <View style={st.monthRow}>
        <Pressable accessibilityLabel="Previous month" onPress={() => setMonth(previousMonth(month))}><Text style={st.arrow}>‹</Text></Pressable>
        <Text style={st.month}>{monthTitle(month)}</Text>
        <Pressable accessibilityLabel="Next month" disabled={isCurrent} onPress={() => setMonth(nextMonth(month))}>
          <Text style={[st.arrow, isCurrent && { opacity: 0.25 }]}>›</Text>
        </Pressable>
      </View>

      <Card style={{ backgroundColor: toneBg, borderColor: tone === 'ok' ? colours.line : toneColour }}>
        <Muted>Spent {isCurrent ? 'so far' : ''}</Muted>
        <Text style={st.total}>{format(spent)}</Text>
        {status ? (
          <>
            <Bar fraction={status.fraction} colour={toneColour} />
            {status.isOver ? (
              <Text style={[st.left, { color: toneColour }]}>{format(money(-status.left.pence))} over your {format(status.limit)} limit</Text>
            ) : (
              <Text style={[st.left, { color: toneColour }]}>
                {percentLeft(status)}% left: {format(status.left)} of {format(status.limit)}
              </Text>
            )}
            {!status.isOver && isCurrent ? <Muted>About {format(status.safePerDay)} a day for the rest of the month</Muted> : null}
            {warning ? <Text style={[st.warning, warning.tone === 'over' && { color: colours.danger }]}>{warning.text}</Text> : null}
          </>
        ) : (
          <Link href="/limit" style={st.link}>Set a monthly limit</Link>
        )}
      </Card>

      {isCurrent ? <WorkBanner /> : null}
      {isCurrent ? <CheckInCard /> : null}

      <Button title="+  Add spending" onPress={() => router.push('/add')} />

      {groups.length === 0 ? (
        <Card><Muted>Nothing yet for {monthTitle(month)}. Add a purchase, or snap a receipt.</Muted></Card>
      ) : (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {groups.map((g, i) => (
            <Pressable key={g.name} accessibilityRole="button" style={[st.row, i > 0 && st.rowLine]}
              onPress={() => router.push({ pathname: '/category/[name]', params: { name: g.name, month: monthKey(month) } })}>
                <Text style={st.icon}>{categoryIcons[g.name] ?? '•'}</Text>
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={st.rowTop}>
                    <Title>{g.name}</Title>
                    <Title>{format(money(g.pence))}</Title>
                  </View>
                  <Bar fraction={g.share} colour={colourFor(g.name)} />
                  <Muted>{Math.round(g.share * 100)}% · {g.count} {g.count === 1 ? 'purchase' : 'purchases'}</Muted>
                </View>
                <Text style={st.chevron}>›</Text>
            </Pressable>
          ))}
        </Card>
      )}

      <Card style={{ gap: 8 }}>
        <View style={st.rowTop}>
          <Title>Your month by day</Title>
          <Pressable accessibilityRole="link" onPress={() => router.push('/all-spending')}><Text style={st.link}>See all spending</Text></Pressable>
        </View>
        <SpendingCalendar month={month} totals={totals} selected={selectedDay} today={todayKey()}
          onSelect={(d) => { setDayFilter(null); setPicked(selectedDay === d ? null : { month: monthKey(month), day: d }); }} />
        {dayString ? (
          <View>
            <View style={[st.rowTop, { paddingTop: 6 }]}>
              <Title>{dayTitle(new Date(`${dayString}T12:00:00`))}</Title>
              <Title>{format(money(totals.get(selectedDay!) ?? 0))}</Title>
            </View>
            {dayCategories.length > 1 ? (
              <View style={st.filters}>
                {[{ category: null as string | null, pence: totals.get(selectedDay!) ?? 0 }, ...dayCategories].map((c) => {
                  const on = activeFilter === c.category;
                  return (
                    <Pressable key={c.category ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: on }}
                      onPress={() => setDayFilter(c.category)} style={[st.filter, on && st.filterOn]}>
                      <Text style={[st.filterText, on && { color: 'white' }]}>
                        {c.category ? `${categoryIcons[c.category] ?? '•'} ${c.category}` : 'All'} {format(money(c.pence))}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {shownDay.length ? shownDay.map((e, i) => <ExpenseRow key={e.id} e={e} first={i === 0} />)
              : <Muted>Nothing spent this day.</Muted>}
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/add', params: { day: dayString } })} style={st.addDay}>
              <Text style={st.link}>+ Add to this day</Text>
            </Pressable>
          </View>
        ) : <Muted>Tap a day to see what you bought.</Muted>}
      </Card>

      <Pressable accessibilityRole="link" onPress={() => router.push('/bills')}>
        <Card style={st.billsRow}>
          <Text style={{ fontSize: 20 }}>🧾</Text>
          <View style={{ flex: 1 }}>
            <Title>Regular bills</Title>
            <Muted>{state.bills.length ? `${state.bills.length} set up · added for you each month` : 'Rent, phone, gym: set them once and they add themselves'}</Muted>
          </View>
          <Text style={st.chev}>›</Text>
        </Card>
      </Pressable>

      {tips.data.length ? (
        <Card style={{ gap: 8 }}>
          <Title>💡 Cheaper elsewhere</Title>
          {tips.data.slice(0, 3).map((t) => (
            <View key={t.productKey} style={st.tip}>
              <Text style={st.tipName}>{t.itemName}</Text>
              <Muted>
                You paid {format(money(t.paidPence))}{t.paidAt ? ` at ${t.paidAt}` : ''}. Usually {format(money(t.usualPence))} at {t.chain}, so you could save {format(money(t.savingPence))}.
              </Muted>
            </View>
          ))}
          <Muted>From prices {t_students(tips.data[0].reports)} shared in {city} in the last 30 days.</Muted>
        </Card>
      ) : null}

      <Card style={{ gap: 10 }}>
        <Title>How you compare with students in {city}</Title>
        {averages.status === 'loading' ? <Muted>Checking…</Muted>
          : comparisons.length === 0 ? (
            <Muted>
              Not enough students in {city} have shared a month yet. Averages appear once 20 have, so the more friends who use the app, the sooner you’ll see them.
            </Muted>
          ) : (
            <>
              {comparisons.map((c) => <CompareRow key={c.category} c={c} />)}
              <Muted>
                Typical range is what most students spent in {monthTitle(avgMonth)} (the middle half), from at least {Math.min(...comparisons.map((c) => c.people))} students.{isCurrent ? ' Yours is this month so far.' : ''}
              </Muted>
            </>
          )}
      </Card>
    </Screen>
  );
}

const t_students = (n: number) => (n >= 3 ? `${n}+ students` : 'students');

const STANDING: Record<Comparison['standing'], { text: string; colour: string }> = {
  above: { text: 'More than most', colour: colours.warn },
  below: { text: 'Less than most', colour: colours.accent },
  within: { text: 'About usual', colour: colours.muted },
  soFar: { text: 'So far', colour: colours.muted },
};

function CompareRow({ c }: { c: Comparison }) {
  const s = STANDING[c.standing];
  return (
    <View style={st.compare}>
      <Text style={st.icon}>{categoryIcons[c.category] ?? '•'}</Text>
      <View style={{ flex: 1 }}>
        <View style={st.rowTop}>
          <Text style={st.tipName}>{c.category}</Text>
          <Text style={[st.standing, { color: s.colour }]}>{s.text}</Text>
        </View>
        <Muted>You {format(money(c.youPence))} · usually £{c.lowPounds}–£{c.highPounds} (middle £{c.medianPounds})</Muted>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { fontSize: 20, fontWeight: '700', color: colours.text },
  arrow: { fontSize: 30, color: colours.accent, paddingHorizontal: 12 },
  total: { fontSize: 34, fontWeight: '700', color: colours.text },
  link: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  left: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  icon: { fontSize: 24, width: 32, textAlign: 'center' },
  chevron: { fontSize: 22, color: colours.muted },
  warning: { color: colours.warn, fontSize: 15, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 24 },
  popup: { maxWidth: 420, width: '100%', alignSelf: 'center', gap: 12 },
  tip: { gap: 2 },
  tipName: { fontSize: 16, fontWeight: '600', color: colours.text },
  compare: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  standing: { fontSize: 14, fontWeight: '600' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 6 },
  filter: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  filterOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  filterText: { fontSize: 13, color: colours.text },
  billsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chev: { fontSize: 22, color: colours.muted },
  addDay: { paddingTop: 10 },
});
