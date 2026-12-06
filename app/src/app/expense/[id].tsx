import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { withRule } from '@/domain/categoriser';
import { deleteExpense, editExpense } from '@/domain/days';
import { format, money, parseAmountToken } from '@/domain/money';
import { dayKey, dayTitle } from '@/domain/month';
import { CATEGORIES } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** Change or delete one purchase. */
export default function EditExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useAppState();
  const e = state.expenses.find((x) => x.id === id);
  const [amount, setAmount] = useState(e ? (e.amountPence / 100).toFixed(2) : '');
  const [shop, setShop] = useState(e?.merchant ?? '');
  const [category, setCategory] = useState(e?.category ?? null);
  const [when, setWhen] = useState(e ? new Date(e.occurredAt) : new Date());
  const [isWork, setIsWork] = useState(e?.isWork ?? false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!e) return <Screen><Muted>This purchase has been deleted.</Muted><Button title="Back" kind="plain" onPress={() => router.back()} /></Screen>;

  const moveDay = (n: number) => { const d = new Date(when); d.setDate(d.getDate() + n); if (d.getTime() <= Date.now()) setWhen(d); };

  function save() {
    const pence = parseAmountToken(amount.trim().replace(/^-/, ''));
    if (pence === null || pence === 0) { setError('Add the amount, for example 4.50'); return; }
    const signed = amount.trim().startsWith('-') ? -pence : pence;
    const merchant = shop.trim() || null;
    update((s) => {
      let next = editExpense(s, e!.id, { amountPence: signed, merchant, category, isWork, occurredAt: when.toISOString() });
      // Your correction is remembered for this shop, and always beats the automatic guess.
      if (merchant && category && category !== e!.category) next = { ...next, rules: withRule(next.rules, merchant, category, isWork) };
      return next;
    });
    router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Purchase' }} />
      <Field label="Amount" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Field label="Where?" placeholder="Shop" value={shop} onChangeText={setShop} />
      <Label>When?</Label>
      <View style={st.dayRow}>
        <Pressable accessibilityLabel="Day before" onPress={() => moveDay(-1)}><Text style={st.arrow}>‹</Text></Pressable>
        <Title>{dayTitle(when)}</Title>
        <Pressable accessibilityLabel="Day after" onPress={() => moveDay(1)} disabled={dayKey(when) >= dayKey(new Date())}>
          <Text style={[st.arrow, dayKey(when) >= dayKey(new Date()) && { opacity: 0.25 }]}>›</Text>
        </Pressable>
      </View>
      <Label>Count this purchase as</Label>
      <Muted>Moves the whole purchase to that category when you save. The app remembers it for this shop next time.</Muted>
      <View style={st.chips}>
        {CATEGORIES.map((c) => (
          <Pressable key={c} onPress={() => setCategory(c)} style={[st.chip, category === c && st.chipOn]}>
            <Text style={[st.chipText, category === c && { color: 'white' }]}>{categoryIcons[c]} {c}</Text>
          </Pressable>
        ))}
      </View>
      <Card>
        <View style={st.dayRow}>
          <View style={{ flex: 1 }}><Title>Work expense</Title><Muted>Doesn’t count towards your limit</Muted></View>
          <Switch value={isWork} onValueChange={setIsWork} trackColor={{ true: colours.accent }} />
        </View>
      </Card>
      {e.items.length ? (
        <Card style={{ gap: 4 }}>
          <Label>Items</Label>
          {e.items.map((i) => (
            <View key={i.id} style={st.itemRow}>
              <Text style={st.itemText} numberOfLines={1}>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.product ?? i.name}</Text>
              <Text style={st.itemText}>{format(money(i.pricePence))}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {error ? <Text style={{ color: colours.danger }}>{error}</Text> : null}
      <Button title="Save changes" onPress={save} />
      {confirmDelete ? (
        <Card style={{ gap: 8, borderColor: colours.danger }}>
          <Title>Delete this purchase?</Title>
          <Muted>It comes off your spending and can’t be brought back.</Muted>
          <Button title="Yes, delete it" onPress={() => { update((s) => deleteExpense(s, e.id)); router.back(); }} />
          <Button title="Keep it" kind="plain" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={{ alignItems: 'center', padding: 10 }}>
          <Text style={{ color: colours.danger, fontSize: 16, fontWeight: '600' }}>Delete purchase</Text>
        </Pressable>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  itemText: { fontSize: 15, color: colours.text, flexShrink: 1 },
});
