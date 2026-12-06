import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { addBill, nextDueDay, removeBill } from '@/domain/checkIn';
import { format, money, parseAmountToken } from '@/domain/money';
import { dayKey, dayTitle } from '@/domain/month';
import { CATEGORIES } from '@/domain/types';
import { Button, Card, Label, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export default function BillsScreen() {
  const state = useAppState();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [category, setCategory] = useState('Bills');
  const pence = amount.trim() ? parseAmountToken(`£${amount.trim().replace(/^£/, '')}`) : null;
  const dayNum = Number(day);
  const valid = name.trim() && pence && Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 31;

  function save() {
    if (!valid) return;
    update((s) => addBill(s, { name, amountPence: pence!, dayOfMonth: dayNum, category }, new Date()));
    setName(''); setAmount(''); setDay('1'); setCategory('Bills');
  }

  return (
    <Screen>
      <Muted>Bills you pay every month, like rent, phone, gym or a travelcard. Each one is added for you on its day, so you don’t have to remember.</Muted>
      {state.bills.length ? (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {state.bills.map((b, n) => (
            <View key={b.id} style={[st.row, n > 0 && st.line]}>
              <Text style={{ fontSize: 20 }}>{categoryIcons[b.category] ?? '•'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={st.name}>{b.name}</Text>
                <Muted>On the {ordinal(b.dayOfMonth)} · next {dayTitle(new Date(`${nextDueDay(b.dayOfMonth, b.startsOn > dayKey(new Date()) ? b.startsOn : dayKey(new Date()))}T12:00:00Z`))}</Muted>
              </View>
              <Text style={st.name}>{format(money(b.amountPence))}</Text>
              <Pressable accessibilityLabel={`Stop ${b.name}`} onPress={() => update((s) => removeBill(s, b.id))}><Text style={st.remove}>✕</Text></Pressable>
            </View>
          ))}
        </Card>
      ) : null}
      <Card style={{ gap: 10 }}>
        <Title>Add a regular bill</Title>
        <TextInput placeholder="Name, e.g. Phone (Giffgaff)" placeholderTextColor={colours.muted} value={name} onChangeText={setName} style={st.input} />
        <View style={st.formRow}>
          <View style={{ flex: 1, gap: 4 }}>
            <Label>Amount</Label>
            <TextInput placeholder="£0.00" placeholderTextColor={colours.muted} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} style={st.input} />
          </View>
          <View style={{ width: 110, gap: 4 }}>
            <Label>Day of month</Label>
            <TextInput keyboardType="number-pad" value={day} onChangeText={setDay} style={st.input} maxLength={2} />
          </View>
        </View>
        <View style={st.chips}>
          {CATEGORIES.filter((c) => c !== 'Groceries' && c !== 'Eating out').map((c) => (
            <Pressable key={c} onPress={() => setCategory(c)} style={[st.chip, category === c && st.chipOn]}>
              <Text style={[st.chipText, category === c && { color: 'white' }]}>{categoryIcons[c]} {c}</Text>
            </Pressable>
          ))}
        </View>
        <Muted>It starts from its next date, so this month isn’t counted twice if you’ve already paid.</Muted>
        <Button title="Add bill" onPress={save} disabled={!valid} />
      </Card>
    </Screen>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 16, color: colours.text },
  remove: { fontSize: 16, color: colours.muted, padding: 4 },
  input: { borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colours.text, backgroundColor: colours.card, minWidth: 0 },
  formRow: { flexDirection: 'row', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { fontSize: 13, color: colours.text },
});
