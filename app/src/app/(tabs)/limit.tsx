import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { limitStatus, overallBudget, setOverallLimit, spentIn } from '@/domain/limit';
import { format, money, parseAmountToken } from '@/domain/money';
import { monthOf, monthTitle } from '@/domain/month';
import { Bar, Button, Card, Field, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';
import { demoState } from '@/state/demo';

export default function LimitScreen() {
  const state = useAppState();
  const now = new Date();
  const month = monthOf(now);
  const budget = overallBudget(state.budgets, month);
  const status = budget ? limitStatus(money(budget.limitPence), spentIn(state.expenses, month), month, now) : null;
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  function save() {
    const pence = parseAmountToken(text.trim());
    if (pence === null || pence <= 0) { setError('Enter an amount, for example 1200'); return; }
    update((s) => setOverallLimit(s, month, pence, new Date()));
    setText(''); setError(null);
  }

  return (
    <Screen>
      <Card>
        <Muted>{monthTitle(month)}</Muted>
        {status ? (
          <>
            <Text style={{ fontSize: 28, fontWeight: '700', color: colours.text }}>{format(status.limit)} limit</Text>
            <Bar fraction={status.fraction} colour={status.fraction >= 1 ? colours.danger : status.fraction >= 0.8 ? colours.warn : colours.accent} />
            <Title>{format(status.spent)} spent · {status.isOver ? `${format(money(-status.left.pence))} over` : `${format(status.left)} left`}</Title>
            <Muted>{status.daysLeft} {status.daysLeft === 1 ? 'day' : 'days'} to go. About {format(status.safePerDay)} a day keeps you on track.</Muted>
            {status.onCourseToGoOver && !status.isOver ? <Text style={{ color: colours.warn }}>At this pace you’ll spend about {format(status.projected)} this month.</Text> : null}
          </>
        ) : <Title>No limit set yet</Title>}
      </Card>
      <Field label={budget ? 'Change your monthly limit' : 'Set a monthly limit'} placeholder="e.g. 1200" keyboardType="decimal-pad" value={text} onChangeText={setText} onSubmitEditing={save} />
      {error ? <Text style={{ color: colours.danger }}>{error}</Text> : null}
      <Button title="Save limit" onPress={save} />
      <Muted>You’ll see a pop-up in the app at 80% and when you reach it, and a line under your spending. Nothing is sent to your phone. Work expenses don’t count, and refunds come off.</Muted>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}><Title>Share my monthly totals</Title></View>
          <Switch value={state.profile.shareTotals} trackColor={{ true: colours.accent }} accessibilityLabel="Share my monthly totals"
            onValueChange={(v) => update((s) => ({ ...s, profile: { ...s.profile, shareTotals: v } }))} />
        </View>
        <Muted>Your category totals, rounded to £5, help new students in {state.profile.city} see what a typical month costs. Never your name, shops, items or exact amounts.</Muted>
      </Card>
      {state.expenses.length === 0 ? <Button kind="plain" title="Fill with sample data to try it out" onPress={() => update((s) => ({ ...demoState(), profile: s.profile }))} /> : null}
    </Screen>
  );
}
