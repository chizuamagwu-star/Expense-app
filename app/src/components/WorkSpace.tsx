import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { format, money } from '@/domain/money';
import { dayKey, dayLabel, shiftDay } from '@/domain/month';
import { activeTrip, claimsList, claimStatus, endTrip, setPurchaseWork, startTrip, tripDays, workPence } from '@/domain/work';
import { Button, Card, Field, Label, Muted, Title } from '@/components/ui';
import { DayPicker } from '@/components/RangePicker';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** The Work side: the trip you're on, its spending day by day, and your claims. */
export function WorkSpace() {
  const state = useAppState();
  const now = new Date();
  const trip = activeTrip(state, now);
  const claims = claimsList(state, now);
  const days = trip ? tripDays(state, trip.id) : [];
  const tripTotal = days.reduce((t, d) => t + d.workPence, 0);
  const [openDay, setOpenDay] = useState<string | null>(dayKey(now));
  const [starting, setStarting] = useState(false);
  const [name, setName] = useState('');
  const [from, setFrom] = useState(dayKey(now));
  const [picking, setPicking] = useState(false);
  const owed = claims.filter((c) => !c.paidAt).reduce((t, c) => t + c.totalPence, 0);
  const setWork = (id: string, work: boolean) => update((s) => ({ ...s, expenses: s.expenses.map((x) => (x.id === id ? setPurchaseWork(x, work) : x)) }));

  return (
    <View style={{ gap: 14 }}>
      {trip ? (
        <Card style={{ gap: 6, borderColor: WORK_BLUE, backgroundColor: '#EAF2FB' }}>
          <Muted>🧳 On work trip since {dayLabel(trip.from, now)}</Muted>
          <Title>{trip.name}</Title>
          <Text style={st.total}>{format(money(tripTotal))}</Text>
          <Muted>to claim so far · anything you add on this side goes on the trip</Muted>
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
          <Muted>Started earlier? Purchases you already added from that day are put on the trip; you can switch any back to Personal.</Muted>
          <Button title="Start trip" onPress={() => { update((s) => ({ ...startTrip(s, name, from, new Date()), view: 'work' })); setStarting(false); setName(''); }} />
          <Button title="Cancel" kind="plain" onPress={() => setStarting(false)} />
        </Card>
      ) : (
        <Card style={{ gap: 8 }}>
          <Title>Going on a work trip?</Title>
          <Muted>Start a trip and everything you add on this Work side goes on it. At the end, one tap makes the claim with your receipts.</Muted>
          <Button title="🧳  Start a work trip" onPress={() => setStarting(true)} />
        </Card>
      )}

      <Button title="+  Add work spending" onPress={() => router.push('/add')} />

      {trip ? (
        <>
          <Label>Trip spending by day</Label>
          {days.length ? days.map((d) => {
            const open = openDay === d.day;
            return (
              <Card key={d.day} style={{ gap: 0, paddingVertical: 4 }}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpenDay(open ? null : d.day)} style={st.dayHead}>
                  <Text style={st.dayTitle}>{dayLabel(d.day, now)}</Text>
                  <Text style={st.dayTitle}>{format(money(d.workPence))} {open ? '▾' : '▸'}</Text>
                </Pressable>
                {open ? d.expenses.map((e) => (
                  <View key={e.id} style={[st.spend, st.line]}>
                    <Pressable style={{ flex: 1 }} accessibilityRole="button" onPress={() => router.push({ pathname: '/expense/[id]', params: { id: e.id } })}>
                      <Text style={st.name}>{merchantName(e)} · {format(money(e.amountPence))}</Text>
                      <Muted>{e.isWork && workPence(e) !== e.amountPence ? `Claiming ${format(money(workPence(e)))} · rest is yours` : e.items.length > 1 ? 'Tap to split items' : e.category ?? ''}</Muted>
                    </Pressable>
                    {([[true, 'Work'], [false, 'Mine']] as const).map(([w, label]) => (
                      <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${merchantName(e)}: ${label}`} accessibilityState={{ selected: e.isWork === w }}
                        onPress={() => setWork(e.id, w)} style={[st.wm, e.isWork === w && (w ? st.wmWork : st.wmMine)]}>
                        <Text style={[st.wmText, e.isWork === w && { color: 'white' }]}>{label}</Text>
                      </Pressable>
                    ))}
                  </View>
                )) : null}
              </Card>
            );
          }) : <Card><Muted>Nothing on this trip yet.</Muted></Card>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button title="End trip" kind="plain" onPress={() => update((s) => endTrip(s, trip.id, new Date()))} /></View>
            <View style={{ flex: 1 }}><Button title="Send claim" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: `trip:${trip.id}` } })} /></View>
          </View>
        </>
      ) : null}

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
      ) : <Card><Muted>No claims yet. Start a trip, or add work spending on this side.</Muted></Card>}
    </View>
  );
}

const st = StyleSheet.create({
  total: { fontSize: 30, fontWeight: '700', color: colours.text },
  row: { flexDirection: 'row', alignItems: 'center' },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 12 },
  day: { fontSize: 17, fontWeight: '600', color: colours.text },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  dayTitle: { fontSize: 16, fontWeight: '700', color: colours.text },
  spend: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 },
  claim: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  status: { fontSize: 13, color: colours.muted, fontWeight: '600' },
  wm: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  wmWork: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  wmMine: { backgroundColor: colours.muted, borderColor: colours.muted },
  wmText: { fontSize: 13, fontWeight: '600', color: colours.text },
});
