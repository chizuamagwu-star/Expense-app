import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addBoughtItem, leftToList } from '@/domain/itemMoves';
import { format, money, parseAmountToken } from '@/domain/money';
import { Expense } from '@/domain/types';
import { Button, Card, Field, Muted, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** "+ Add what you bought" for a purchase that came in as a total (a card tap, TfL), or a line a receipt missed. */
export function AddBought({ e }: { e: Expense }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const state = useAppState();
  const left = leftToList(e);

  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={st.open}>
        <Text style={st.link}>{e.items.length ? '+ Add another item' : '+ Add what you bought'}</Text>
        {e.items.length ? null : <Muted>So it shows in Insights as items, not just a total. Optional.</Muted>}
      </Pressable>
    );
  }

  function add() {
    const p = price.trim() ? parseAmountToken(price.trim()) : null;
    if (price.trim() && p === null) { setError('Type the price like 1.45, or leave it empty'); return; }
    const next = addBoughtItem(state, e.id, { name, quantity: qty, pricePence: p });
    if (!name.trim()) { setError('Type what you bought'); return; }
    if (next === state) { setError(`That’s more than the ${format(money(left))} not yet listed`); return; }
    update(() => next);
    setName(''); setQty(1); setPrice(''); setError(null);
  }

  return (
    <Card style={{ gap: 8 }}>
      <Title>What did you buy?</Title>
      <Field label="Item" placeholder="e.g. Oat milk" value={name} onChangeText={setName} />
      <View style={st.row}>
        <Text style={st.label}>How many</Text>
        <Pressable accessibilityLabel="One fewer" onPress={() => setQty(Math.max(1, qty - 1))}><Text style={st.step}>−</Text></Pressable>
        <Text style={st.qty}>{qty}</Text>
        <Pressable accessibilityLabel="One more" onPress={() => setQty(qty + 1)}><Text style={st.step}>+</Text></Pressable>
      </View>
      <Field label="Price for all of them (optional)" placeholder="e.g. 2.90" keyboardType="decimal-pad" value={price} onChangeText={setPrice} />
      {e.amountPence > 0 ? <Muted>{format(money(left))} of {format(money(e.amountPence))} not listed yet. The total stays the same.</Muted> : null}
      {error ? <Text style={{ color: colours.danger }}>{error}</Text> : null}
      <Button title="Add item" onPress={add} />
      <Button title="Done" kind="plain" onPress={() => { setOpen(false); setError(null); }} />
    </Card>
  );
}

const st = StyleSheet.create({
  open: { paddingVertical: 6, gap: 2 },
  link: { color: colours.accent, fontWeight: '600', fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  label: { flex: 1, fontSize: 15, color: colours.text },
  step: { fontSize: 24, color: colours.accent, paddingHorizontal: 10 },
  qty: { fontSize: 17, fontWeight: '600', color: colours.text, minWidth: 20, textAlign: 'center' },
});
