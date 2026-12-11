import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { categoryGroups } from '@/domain/breakdown';
import { expensesIn } from '@/domain/limit';
import { format, money } from '@/domain/money';
import { dayTitle, monthOf, monthTitle, parseMonthKey } from '@/domain/month';
import { Card, Label, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colours } from '@/components/theme';
import { useAppState } from '@/state/store';
import { useShopSheet } from '@/components/ShopSheet';

export default function CategoryScreen() {
  const { name, month: key } = useLocalSearchParams<{ name: string; month?: string }>();
  const month = (key && parseMonthKey(key)) || monthOf(new Date());
  const state = useAppState();
  const openShop = useShopSheet();
  const group = useMemo(() => categoryGroups(expensesIn(state.expenses, month)).find((g) => g.name === name), [state.expenses, month, name]);

  return (
    <Screen>
      <Stack.Screen options={{ title: name }} />
      <Card>
        <Muted>{categoryIcons[name] ?? ''} {name} · {monthTitle(month)}</Muted>
        <Text style={st.total}>{format(money(group?.pence ?? 0))}</Text>
        {group ? <Muted>{Math.round(group.share * 100)}% of your spending this month</Muted> : null}
      </Card>
      {group ? (
        <>
          <Label>Where</Label>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {group.merchants.map((m, i) => (
              <Pressable key={m.name} accessibilityRole="button" style={[st.row, i > 0 && st.line]}
                onPress={() => openShop(m.name)}>
                <View style={{ flex: 1 }}><Title>{m.name}</Title><Muted>{m.count} {m.count === 1 ? 'time' : 'times'}</Muted></View>
                <Title>{format(money(m.pence))} ›</Title>
              </Pressable>
            ))}
          </Card>
          <Label>Purchases</Label>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {group.allocations.map((a, i) => (
              <Pressable key={`${a.expenseId}-${a.itemName ?? ''}-${i}`} accessibilityRole="button" onPress={() => router.push(`/expense/${a.expenseId}`)} style={[st.row, i > 0 && st.line]}>
                <View style={{ flex: 1 }}>
                  <Title>{a.itemName ?? a.merchant}</Title>
                  <Muted>{a.itemName ? `${a.merchant} · ` : ''}{dayTitle(new Date(a.occurredAt))}</Muted>
                </View>
                <Title>{format(money(a.pence))}</Title>
                <Text style={st.chev}>›</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : <Muted>No spending here this month.</Muted>}
    </Screen>
  );
}

const st = StyleSheet.create({
  total: { fontSize: 30, fontWeight: '700', color: colours.text },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 8 },
  chev: { fontSize: 20, color: colours.muted },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
});
