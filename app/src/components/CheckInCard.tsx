import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { addForgotten, addTypedForgotten, answerCheckIn, CHECK_IN_OPTIONS, checkInDue, CheckIn, usualFor } from '@/domain/checkIn';
import { format, money, parseAmountToken } from '@/domain/money';
import { dayTitle } from '@/domain/month';
import { Button, Card, Muted, Title } from '@/components/ui';
import { ReminderPrompt } from '@/components/Reminder';
import { colours } from '@/components/theme';
import { getState, update, useAppState } from '@/state/store';
import { merchantName } from '@/domain/breakdown';
import { setPurchaseWork, tripSpendsOn, workPence } from '@/domain/work';

/** On a trip day: "Anything here that was yours?" with a Work / Mine switch per purchase. */
function TripCheck({ day }: { day: string }) {
  const state = useAppState();
  const spends = tripSpendsOn(state, day);
  if (!spends.length) return null;
  const set = (id: string, work: boolean) => update((s) => ({ ...s, expenses: s.expenses.map((x) => (x.id === id ? setPurchaseWork(x, work) : x)) }));
  return (
    <View style={st.trip}>
      <Text style={st.tripTitle}>🧳 Trip spends: anything here that was yours?</Text>
      {spends.map((e) => (
        <View key={e.id} style={st.tripRow}>
          <Pressable style={{ flex: 1 }} accessibilityRole="button" onPress={() => router.push({ pathname: '/expense/[id]', params: { id: e.id } })}>
            <Text style={st.tripName}>{merchantName(e)} · {format(money(e.amountPence))}</Text>
            {e.isWork && workPence(e) !== e.amountPence ? <Muted>Claiming {format(money(workPence(e)))}</Muted> : e.items.length > 1 ? <Muted>Split items ›</Muted> : null}
          </Pressable>
          {([[true, 'Work'], [false, 'Mine']] as const).map(([w, label]) => (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${merchantName(e)}: ${label}`} accessibilityState={{ selected: e.isWork === w }}
              onPress={() => set(e.id, w)} style={[st.wm, e.isWork === w && (w ? st.wmWork : st.wmMine)]}>
              <Text style={[st.wmText, e.isWork === w && { color: 'white' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

/** "Did you forget anything?" From 10pm about today; the next morning about yesterday if it went unanswered. */
export function CheckInCard() {
  const state = useAppState();
  const due = checkInDue(state, new Date());
  const [open, setOpen] = useState<CheckIn | null>(null); // stays open after adding, for "anything else?"
  const [added, setAdded] = useState<string[]>([]);
  const [option, setOption] = useState<string | null>(null);
  const [shop, setShop] = useState('');
  const [amount, setAmount] = useState('');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ask = open ?? due;
  if (!ask) return null;

  const pence = amount.trim() ? parseAmountToken(`£${amount.trim().replace(/^£/, '')}`) : null;
  const reset = () => { setOption(null); setShop(''); setAmount(''); setTyped(''); setError(null); };

  function pick(id: string) {
    if (option === id) { reset(); return; }
    reset();
    setOption(id);
    if (id === 'other') return;
    const usual = usualFor(getState(), id, new Date());
    if (usual) { setShop(usual.merchant ?? ''); setAmount((usual.pence / 100).toFixed(2)); }
  }

  function save() {
    if (!ask) return;
    if (option === 'other') {
      let err: string | null = null;
      update((s) => { const r = addTypedForgotten(s, ask.day, typed); err = r.error; return r.state; });
      if (err) { setError(err); return; }
      setAdded([...added, typed.trim()]);
    } else if (option && pence) {
      update((s) => addForgotten(s, ask.day, option, pence, shop));
      const label = CHECK_IN_OPTIONS.find((o) => o.id === option)?.label ?? '';
      setAdded([...added, `${shop.trim() || label} ${format(money(pence))}`]);
    } else return;
    setOpen(ask);
    reset();
  }

  function done() {
    if (ask) update((s) => answerCheckIn(s, ask.day));
    setOpen(null); setAdded([]); reset();
  }

  const title = added.length ? 'Anything else?' : ask.when === 'today' ? 'Did you forget anything today?' : 'Did you forget anything yesterday?';
  return (
    <Card style={{ gap: 10, borderColor: colours.accent }}>
      <View>
        <Title>{title}</Title>
        <Muted>{ask.when === 'yesterday' ? `${dayTitle(new Date(`${ask.day}T12:00:00Z`))}. ` : ''}Things like TfL or bills often show up later.</Muted>
      </View>
      <TripCheck day={ask.day} />
      {added.length ? <Text style={st.added}>✓ Added {added.join(', ')}</Text> : null}
      <View style={st.chips}>
        {[...CHECK_IN_OPTIONS, { id: 'other', label: 'Something else', icon: '✏️' }].map((o) => (
          <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: option === o.id }} onPress={() => pick(o.id)} style={[st.chip, option === o.id && st.chipOn]}>
            <Text style={[st.chipText, option === o.id && { color: 'white' }]}>{o.icon} {o.label}</Text>
          </Pressable>
        ))}
      </View>
      {option === 'other' ? (
        <TextInput autoFocus placeholder='e.g. "haircut 12" or "Boots 6.50"' placeholderTextColor={colours.muted} value={typed}
          onChangeText={(t) => { setTyped(t); setError(null); }} onSubmitEditing={save} returnKeyType="done" style={st.input} />
      ) : option ? (
        <>
          <View style={st.row}>
            <TextInput placeholder="Where? (optional)" placeholderTextColor={colours.muted} value={shop} onChangeText={setShop} style={[st.input, { flex: 1 }]} />
            <TextInput placeholder="£0.00" placeholderTextColor={colours.muted} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} style={[st.input, { width: 96 }]} />
          </View>
          {option === 'bills' ? (
            <Pressable onPress={() => router.push('/bills')}><Text style={st.link}>Pay the same bill every month? Set it up once</Text></Pressable>
          ) : null}
        </>
      ) : null}
      {error ? <Text style={{ color: colours.danger }}>{error}</Text> : null}
      {option ? <Button title={`Add to ${ask.when}`} onPress={save} disabled={option === 'other' ? !typed.trim() : !pence} /> : null}
      <Button title={added.length ? 'That’s everything' : 'No, all done'} kind="plain" onPress={done} />
      <ReminderPrompt />
    </Card>
  );
}

const st = StyleSheet.create({
  trip: { gap: 6, padding: 10, borderRadius: 10, backgroundColor: '#EAF2FB' },
  tripTitle: { fontSize: 15, fontWeight: '700', color: colours.text },
  tripRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tripName: { fontSize: 15, color: colours.text },
  wm: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  wmWork: { backgroundColor: '#257de0', borderColor: '#257de0' },
  wmMine: { backgroundColor: colours.muted, borderColor: colours.muted },
  wmText: { fontSize: 13, fontWeight: '600', color: colours.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { fontSize: 14, color: colours.text },
  row: { flexDirection: 'row', gap: 8 },
  input: { borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colours.text, backgroundColor: colours.card, minWidth: 0 },
  link: { color: colours.accent, fontWeight: '600', fontSize: 14 },
  added: { color: colours.accent, fontSize: 14 },
});
