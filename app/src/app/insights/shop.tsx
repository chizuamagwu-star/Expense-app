import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Period, PeriodKind, periodLabel, purchasesAt } from '@/domain/insights';
import { format, money } from '@/domain/money';
import { Card, Muted, Screen, Title } from '@/components/ui';
import { ExpenseRow } from '@/components/Spending';
import { useAppState } from '@/state/store';

/** Every purchase at one shop over a period. */
export default function InsightsShop() {
  const q = useLocalSearchParams<{ name: string; kind: PeriodKind; from: string; to: string }>();
  const period: Period = { kind: q.kind, from: q.from, to: q.to };
  const state = useAppState();
  const list = useMemo(() => purchasesAt(state.expenses, period, q.name), [state.expenses, q.name, q.from, q.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = list.reduce((t, e) => t + e.amountPence, 0);
  return (
    <Screen>
      <Stack.Screen options={{ title: q.name }} />
      <Card>
        <Muted>{q.name} · {periodLabel(period)}</Muted>
        <Title>{list.length} {list.length === 1 ? 'visit' : 'visits'} · {format(money(total))}</Title>
      </Card>
      <Card style={{ gap: 0, paddingVertical: 2 }}>
        {list.map((e, i) => <ExpenseRow key={e.id} e={e} first={i === 0} />)}
      </Card>
    </Screen>
  );
}
