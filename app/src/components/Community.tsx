import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { categoryGroups } from '@/domain/breakdown';
import { compareWithCity, Comparison } from '@/domain/benchmark';
import { expensesIn } from '@/domain/limit';
import { format, money } from '@/domain/money';
import { compareMonths, monthKey, monthOf, monthTitle, previousMonth } from '@/domain/month';
import { Card, Muted, Title } from '@/components/ui';
import { categoryIcons, colours } from '@/components/theme';
import { useCheaperTips, useCityAverages } from '@/services/community';
import { useAppState } from '@/state/store';

/** "Cheaper elsewhere" tips and how a month compares with students in your city (moved here from the home page). */
export function Community({ month }: { month: { year: number; month: number } }) {
  const state = useAppState();
  const isCurrent = compareMonths(month, monthOf(new Date())) === 0;
  const groups = useMemo(() => categoryGroups(expensesIn(state.expenses, month)), [state.expenses, month]);
  // Compare with last month's city figures while this month is still running (full months only).
  const avgMonth = isCurrent ? previousMonth(month) : month;
  const city = state.profile.city || 'London';
  const averages = useCityAverages(monthKey(avgMonth), city);
  const comparisons = useMemo(() => compareWithCity(groups.map((g) => ({ name: g.name, pence: g.pence })), averages.data, !isCurrent), [groups, averages.data, isCurrent]);
  const tips = useCheaperTips();

  return (
    <>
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
        <Title>How {monthTitle(month)} compares with students in {city}</Title>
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
    </>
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
  rowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  icon: { fontSize: 24, width: 32, textAlign: 'center' },
  tip: { gap: 2 },
  tipName: { fontSize: 16, fontWeight: '600', color: colours.text },
  compare: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  standing: { fontSize: 14, fontWeight: '600' },
});
