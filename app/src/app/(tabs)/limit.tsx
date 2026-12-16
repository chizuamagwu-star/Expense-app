import { SharingSwitch } from '@/components/SharingSwitch';
import { ReminderSwitch } from '@/components/Reminder';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { limitStatus, limitTone, overallBudget, setOverallLimit, spentIn } from '@/domain/limit';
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
            <Bar fraction={status.fraction} colour={limitTone(status.fraction) === 'red' ? colours.danger : limitTone(status.fraction) === 'amber' ? colours.amber : colours.accent} />
            <Title>{format(status.spent)} spent · {status.isOver ? `${format(money(-status.left.pence))} over` : `${format(status.left)} left`}</Title>
            <Muted>{status.daysLeft} {status.daysLeft === 1 ? 'day' : 'days'} to go. About {format(status.safePerDay)} a day keeps you on track.</Muted>
            {status.onCourseToGoOver && !status.isOver ? <Text style={{ color: colours.warn }}>At this pace you’ll spend about {format(status.projected)} this month.</Text> : null}
          </>
        ) : <Title>No limit set yet</Title>}
      </Card>
      <Field label={budget ? 'Change your monthly limit' : 'Set a monthly limit'} placeholder="e.g. 1200" keyboardType="decimal-pad" value={text} onChangeText={setText} onSubmitEditing={save} />
      {error ? <Text style={{ color: colours.danger }}>{error}</Text> : null}
      <Button title="Save limit" onPress={save} />
      <Muted>Your spending turns amber at 60% and red at 85%. You’ll see a pop-up at 85% and when you reach it, and a line under your spending. Limit warnings never come as notifications. Work expenses don’t count, and refunds come off.</Muted>
      <Pressable accessibilityRole="link" onPress={() => router.push('/bills')}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 20 }}>🧾</Text>
          <View style={{ flex: 1 }}>
            <Title>Regular bills</Title>
            <Muted>{state.bills.length ? `${state.bills.length} set up · added for you each month` : 'Rent, phone, gym: set them once and they add themselves'}</Muted>
          </View>
          <Text style={{ fontSize: 22, color: colours.muted }}>›</Text>
        </Card>
      </Pressable>
      <ReminderSwitch />
      <SharingSwitch value={state.profile.shareTotals} city={state.profile.city}
        onChange={(v) => update((s) => ({ ...s, profile: { ...s.profile, shareTotals: v } }))} />
      {state.expenses.length === 0 ? <Button kind="plain" title="Fill with sample data to try it out" onPress={() => update((s) => ({ ...demoState(), profile: s.profile }))} /> : null}
    </Screen>
  );
}
