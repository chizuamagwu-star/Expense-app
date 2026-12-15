import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { addMileage, MILEAGE_RATE_PENCE } from '@/domain/claimSections';
import { format, money } from '@/domain/money';
import { dayKey } from '@/domain/month';
import { Button, Card, Field, Label, Muted, Screen } from '@/components/ui';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update } from '@/state/store';

/** "I drove": a car journey on a claim. No receipt to snap; paid at 45p a mile. */
export default function MileageScreen() {
  const { claim } = useLocalSearchParams<{ claim?: string }>();
  const [[today, yesterday]] = useState(() => { const n = new Date(); return [dayKey(n), dayKey(new Date(n.getTime() - 86400000))]; });
  const [day, setDay] = useState(today);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [miles, setMiles] = useState('');
  const [back, setBack] = useState(false);
  const m = parseFloat(miles.replace(',', '.'));
  const total = m > 0 ? m * (back ? 2 : 1) : 0;
  const ok = total > 0 && /^\d{4}-\d{2}-\d{2}$/.test(day);

  function save() {
    const tripId = claim?.startsWith('trip:') ? claim.slice(5) : null;
    update((s) => addMileage(s, { tripId }, day, from.trim() || 'Start', to.trim() || 'Destination', m, back, new Date()));
    router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'I drove' }} />
      <Muted>A journey in your own car. There’s no receipt, so it’s paid by the mile: {MILEAGE_RATE_PENCE}p a mile, HMRC’s rate.</Muted>
      <Label>When?</Label>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {[[today, 'Today'], [yesterday, 'Yesterday']].map(([d, l]) => (
          <Pressable key={d} accessibilityRole="button" onPress={() => setDay(d)} style={[st.chip, day === d && st.chipOn]}><Text style={[st.chipText, day === d && { color: 'white' }]}>{l}</Text></Pressable>
        ))}
      </View>
      <Field label="Or the date (YYYY-MM-DD)" value={day} onChangeText={setDay} />
      <Field label="From" placeholder="e.g. South Kensington" value={from} onChangeText={setFrom} />
      <Field label="To" placeholder="e.g. Silwood Park" value={to} onChangeText={setTo} />
      <Field label="Miles (one way)" placeholder="e.g. 25" keyboardType="decimal-pad" value={miles} onChangeText={setMiles} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, fontSize: 15, color: colours.text }}>Return journey (count both ways)</Text>
        <Switch value={back} onValueChange={setBack} accessibilityLabel="Return journey" />
      </Card>
      {total > 0 ? <Text style={st.sum}>{total} miles × {MILEAGE_RATE_PENCE}p = {format(money(Math.round(total * MILEAGE_RATE_PENCE)))}</Text> : null}
      <Button title="Add to claim" disabled={!ok} onPress={save} />
    </Screen>
  );
}

const st = StyleSheet.create({
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: 'white' },
  chipOn: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  chipText: { fontSize: 14, color: colours.text },
  sum: { fontSize: 18, fontWeight: '700', color: colours.text },
});
