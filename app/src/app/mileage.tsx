import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { addMileage } from '@/domain/claimSections';
import { HMRC_RATE_PENCE, LATER_RATE_PENCE, mileagePay, milesBefore, MILES_AT_FIRST_RATE, rateFor, reliefText, setPayerRate, taxYearStart } from '@/domain/mileage';
import { format, money } from '@/domain/money';
import { dayKey } from '@/domain/month';
import { Button, Card, Field, Label, Muted, Screen } from '@/components/ui';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** "I drove": a car journey on a claim. No receipt to snap; paid by the mile (HMRC's rate unless the payer pays less). */
export default function MileageScreen() {
  const { claim } = useLocalSearchParams<{ claim?: string }>();
  const [[today, yesterday]] = useState(() => { const n = new Date(); return [dayKey(n), dayKey(new Date(n.getTime() - 86400000))]; });
  const [day, setDay] = useState(today);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [miles, setMiles] = useState('');
  const [back, setBack] = useState(false);
  const [editRate, setEditRate] = useState(false);
  const [rateText, setRateText] = useState('');
  const state = useAppState();
  const tripId = claim?.startsWith('trip:') ? claim.slice(5) : null;
  const payer = state.trips.find((t) => t.id === tripId)?.payer ?? null;
  const rate = rateFor(state, payer);
  const m = parseFloat(miles.replace(',', '.'));
  const total = m > 0 ? Math.round(m * (back ? 2 : 1) * 10) / 10 : 0;
  const ok = total > 0 && /^\d{4}-\d{2}-\d{2}$/.test(day);
  const before = ok ? milesBefore(state.expenses, day) : 0;
  const pay = mileagePay(before, total, rate);
  const relief = reliefText(rate);
  const since = new Date(`${taxYearStart(ok ? day : today)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

  function saveRate() {
    const p = parseFloat(rateText.replace(',', '.').replace(/p$/i, ''));
    if (p > 0) update((s) => setPayerRate(s, payer, p));
    setEditRate(false);
  }

  function save() {
    update((s) => addMileage(s, { tripId }, day, from.trim() || 'Start', to.trim() || 'Destination', m, back, new Date(), rate));
    router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'I drove' }} />
      <Muted>A journey in your own car. There’s no receipt, so it’s paid by the mile: {rate}p a mile{rate === HMRC_RATE_PENCE ? ', HMRC’s rate' : ` (what ${payer || 'your payer'} pays)`}, then {Math.min(rate, LATER_RATE_PENCE)}p after {MILES_AT_FIRST_RATE.toLocaleString('en-GB')} miles in a tax year.</Muted>
      {editRate ? (
        <Card style={{ gap: 8 }}>
          <Field label={`Pence a mile ${payer || 'your payer'} pays`} placeholder="e.g. 45" keyboardType="decimal-pad" value={rateText} onChangeText={setRateText} />
          <Button title="Save" onPress={saveRate} />
          {rate !== HMRC_RATE_PENCE ? <Button kind="plain" title={`Use HMRC’s ${HMRC_RATE_PENCE}p again`} onPress={() => { update((s) => setPayerRate(s, payer, HMRC_RATE_PENCE)); setEditRate(false); }} /> : null}
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => { setRateText(String(rate)); setEditRate(true); }}>
          <Text style={st.link}>{rate === HMRC_RATE_PENCE ? 'Your payer pays less? Change the rate ›' : 'Change the rate ›'}</Text>
        </Pressable>
      )}
      {relief ? <Muted>{relief}</Muted> : null}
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
      {total > 0 ? (
        <Text style={st.sum}>
          {pay.laterMiles ? `${pay.firstMiles ? `${pay.firstMiles} × ${rate}p + ` : ''}${pay.laterMiles} × ${Math.min(rate, LATER_RATE_PENCE)}p` : `${total} miles × ${rate}p`} = {format(money(pay.pence))}
        </Text>
      ) : null}
      {before > 0 ? <Muted>{before.toLocaleString('en-GB')} miles logged since {since}{pay.laterMiles ? `, so miles past ${MILES_AT_FIRST_RATE.toLocaleString('en-GB')} are at ${Math.min(rate, LATER_RATE_PENCE)}p` : ''}.</Muted> : null}
      <Button title="Add to claim" disabled={!ok} onPress={save} />
    </Screen>
  );
}

const st = StyleSheet.create({
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: 'white' },
  chipOn: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  chipText: { fontSize: 14, color: colours.text },
  sum: { fontSize: 18, fontWeight: '700', color: colours.text },
  link: { fontSize: 14, color: WORK_BLUE, fontWeight: '600' },
});
