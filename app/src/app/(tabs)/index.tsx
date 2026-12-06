import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { categoryGroups } from '@/domain/breakdown';
import { expensesIn, limitStatus, limitWarning, overallBudget, spentIn } from '@/domain/limit';
import { format, money } from '@/domain/money';
import { compareMonths, monthKey, monthOf, ukDateParts, monthTitle, nextMonth, previousMonth } from '@/domain/month';
import { Bar, Button, Card, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colourFor, colours } from '@/components/theme';
import { dismissPopup, useAppState, useLimitPopup } from '@/state/store';
import { compareWithCity, Comparison } from '@/domain/benchmark';
import { useCheaperTips, useCityAverages } from '@/services/community';

export default function SpendingScreen() {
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

  // Compare with last month's city figures while this month is still running (full months only).
  const avgMonth = isCurrent ? previousMonth(month) : month;
  const city = state.profile.city || 'London';
  const averages = useCityAverages(monthKey(avgMonth), city);
  const comparisons = useMemo(() => compareWithCity(groups.map((g) => ({ name: g.name, pence: g.pence })), averages.data, !isCurrent), [groups, averages.data, isCurrent]);
  const tips = useCheaperTips();

  return (
    <Screen>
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

      <Card>
        <Muted>Spent {isCurrent ? 'so far' : ''}</Muted>
        <Text style={st.total}>{format(spent)}</Text>
        {status ? (
          <>
            <Bar fraction={status.fraction} colour={status.fraction >= 1 ? colours.danger : status.fraction >= 0.8 ? colours.warn : colours.accent} />
            <Muted>
              {status.isOver
                ? `${format(money(-status.left.pence))} over your ${format(status.limit)} limit`
                : `${format(status.left)} left of ${format(status.limit)}${isCurrent ? ` · about ${format(status.safePerDay)} a day` : ''}`}
            </Muted>
            {warning ? <Text style={[st.warning, warning.tone === 'over' && { color: colours.danger }]}>{warning.text}</Text> : null}
          </>
        ) : (
          <Link href="/limit" style={st.link}>Set a monthly limit</Link>
        )}
      </Card>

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
});
