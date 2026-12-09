import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { format, money } from '@/domain/money';
import { dayKey, dayLabel, shiftDay } from '@/domain/month';
import { activeTrip, claimsList, claimStatus, endTrip, startTrip } from '@/domain/work';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { DayPicker } from '@/components/RangePicker';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Work trips and the claims made from them. */
export default function WorkScreen() {
  const state = useAppState();
  const now = new Date();
  const trip = activeTrip(state, now);
  const claims = claimsList(state, now);
  const [starting, setStarting] = useState(false);
  const [name, setName] = useState('');
  const [from, setFrom] = useState(dayKey(now));
  const [picking, setPicking] = useState(false);
  const owed = claims.filter((c) => !c.paidAt).reduce((t, c) => t + c.totalPence, 0);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Work trips and claims' }} />
      {trip ? (
        <Card style={{ gap: 8, borderColor: '#257de0' }}>
          <Title>🧳 On work trip: {trip.name}</Title>
          <Muted>Since {dayLabel(trip.from, now)}. Everything you add counts as work until you end the trip.</Muted>
          <Button title="End trip and send claim" onPress={() => { update((s) => endTrip(s, trip.id, new Date())); router.push({ pathname: '/claim/[key]', params: { key: `trip:${trip.id}` } }); }} />
        </Card>
      ) : starting ? (
        <Card style={{ gap: 8 }}>
          <Title>Start a work trip</Title>
          <Field label="Trip name" placeholder="e.g. Manchester client visit" value={name} onChangeText={setName} />
          <Label>Started</Label>
          <View style={st.row}>
            <Pressable accessibilityLabel="Day before" onPress={() => setFrom(shiftDay(from, -1))}><Text style={st.arrow}>‹</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Choose the day on a calendar" onPress={() => setPicking(!picking)} style={{ flex: 1, alignItems: 'center' }}>
              <Text style={st.day}>{dayLabel(from, now)} 📅</Text>
            </Pressable>
            <Pressable accessibilityLabel="Day after" disabled={from >= dayKey(now)} onPress={() => setFrom(shiftDay(from, 1))}>
              <Text style={[st.arrow, from >= dayKey(now) && { opacity: 0.25 }]}>›</Text>
            </Pressable>
          </View>
          {picking ? <DayPicker day={from} onCancel={() => setPicking(false)} onPick={(d) => { setFrom(d); setPicking(false); }} /> : null}
          <Muted>Purchases from this day on count as work, including ones you already added. Cigarettes and alcohol start as yours. You can switch anything.</Muted>
          <Button title="Start trip" onPress={() => { update((s) => startTrip(s, name, from, new Date())); setStarting(false); setName(''); }} />
          <Button title="Cancel" kind="plain" onPress={() => setStarting(false)} />
        </Card>
      ) : (
        <Card style={{ gap: 8 }}>
          <Title>Going on a work trip?</Title>
          <Muted>Start a trip and everything you spend counts as work. At the end, one tap makes the claim with your receipts.</Muted>
          <Button title="🧳  Start a work trip" onPress={() => setStarting(true)} />
          <Muted>For a single work spend on a normal day, open the purchase and switch on Work expense.</Muted>
        </Card>
      )}

      <Label>Claims{owed ? ` · ${format(money(owed))} to get back` : ''}</Label>
      {claims.length ? (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {claims.map((c, i) => (
            <Pressable key={c.key} accessibilityRole="button" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: c.key } })} style={[st.claim, i > 0 && st.line]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.name}>{c.name}</Text>
                <Muted>{niceDay(c.from)}{c.to !== c.from ? ` – ${niceDay(c.to)}` : ''} · {c.lines.length} {c.lines.length === 1 ? 'purchase' : 'purchases'}</Muted>
                <Text style={[st.status, c.paidAt ? { color: colours.accent } : null]}>{claimStatus(c)}</Text>
              </View>
              <Text style={st.name}>{format(money(c.totalPence))} ›</Text>
            </Pressable>
          ))}
        </Card>
      ) : <Card><Muted>No claims yet. Start a trip, or mark a purchase as a work expense.</Muted></Card>}
    </Screen>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 12 },
  day: { fontSize: 17, fontWeight: '600', color: colours.text },
  claim: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 16, fontWeight: '600', color: colours.text },
  status: { fontSize: 13, color: colours.muted, fontWeight: '600' },
});
