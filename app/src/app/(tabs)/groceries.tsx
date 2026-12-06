import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addItem, addStaple, generateList, listFor, removeGrocery, staples, toggleGrocery } from '@/domain/grocery';
import { monthOf, monthTitle } from '@/domain/month';
import { Button, Card, Field, Label, Muted, Screen } from '@/components/ui';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

export default function GroceriesScreen() {
  const state = useAppState();
  const month = monthOf(new Date());
  const items = listFor(state.groceries, month);
  const regulars = staples(state.groceries);
  const [text, setText] = useState('');
  const [staple, setStaple] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  function make() {
    let summary = '';
    update((s) => {
      const r = generateList(s, month, new Date());
      summary = r.result.total === 0 ? 'Your list already has everything.' : `Added ${r.result.total} ${r.result.total === 1 ? 'item' : 'items'}.`;
      return r.state;
    });
    setMessage(summary);
  }
  function add() {
    if (!text.trim()) return;
    update((s) => addItem(s, text, 'manual', month, new Date()));
    setText('');
  }

  const left = items.filter((i) => !i.isTicked).length;
  return (
    <Screen>
      <Card>
        <Muted>{monthTitle(month)}</Muted>
        <Text style={st.big}>{items.length === 0 ? 'No list yet' : `${left} to buy`}</Text>
        <Button title="Make this month’s list" onPress={make} />
        {message ? <Muted>{message}</Muted> : <Muted>Adds your regulars, anything not bought last month, and things you buy most months.</Muted>}
      </Card>

      <Field label="Add something" placeholder="e.g. 2 oat milk" value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" />

      {items.length ? (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {items.map((i, n) => (
            <View key={i.id} style={[st.row, n > 0 && st.line]}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: i.isTicked }} onPress={() => update((s) => toggleGrocery(s, i.id))} style={st.tick}>
                <Text style={st.tickText}>{i.isTicked ? '☑︎' : '☐'}</Text>
                <Text style={[st.name, i.isTicked && st.done]}>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.name}</Text>
              </Pressable>
              <Pressable accessibilityLabel={`Remove ${i.name}`} onPress={() => update((s) => removeGrocery(s, i.id))}><Text style={st.remove}>✕</Text></Pressable>
            </View>
          ))}
        </Card>
      ) : null}

      <Label>Every month</Label>
      <Card>
        {regulars.length ? <Text style={st.name}>{regulars.map((r) => r.name).join(', ')}</Text> : <Muted>Things you buy every month go on each new list.</Muted>}
        <Field label="" placeholder="Add a regular, e.g. Rice" value={staple} onChangeText={setStaple}
          onSubmitEditing={() => { if (staple.trim()) { update((s) => addStaple(s, staple)); setStaple(''); } }} returnKeyType="done" />
      </Card>
    </Screen>
  );
}

const st = StyleSheet.create({
  big: { fontSize: 26, fontWeight: '700', color: colours.text },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  tick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tickText: { fontSize: 20, color: colours.accent },
  name: { fontSize: 16, color: colours.text },
  done: { color: colours.muted, textDecorationLine: 'line-through' },
  remove: { fontSize: 16, color: colours.muted, padding: 6 },
});
