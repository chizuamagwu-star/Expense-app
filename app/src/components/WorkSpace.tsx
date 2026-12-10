import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { format, money } from '@/domain/money';
import { dayKey, dayLabel, shiftDay } from '@/domain/month';
import { activeTrip, claimsList, claimStatus, endTrip, openClaims, setPurchaseWork, startTrip, tripDays, workPence } from '@/domain/work';
import { Trip } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Title } from '@/components/ui';
import { DayPicker } from '@/components/RangePicker';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const PAYERS = ['School', 'Company', 'Student union'];

/** The Work side: your open claims with their spending day by day, and every claim to send or chase. */
export function WorkSpace() {
  const state = useAppState();
  const now = new Date();
  const open = openClaims(state, now);
  const current = activeTrip(state, now);
  const claims = claimsList(state, now);
  const [starting, setStarting] = useState(false);
  const owed = claims.filter((c) => !c.paidAt).reduce((t, c) => t + c.totalPence, 0);

  return (
    <View style={{ gap: 14 }}>
      {open.map((t) => <OpenClaim key={t.id} trip={t} current={current?.id === t.id} />)}

      {starting ? <StartClaim onDone={() => setStarting(false)} /> : open.length ? (
        <Button title="+  Start another claim" kind="plain" onPress={() => setStarting(true)} />
      ) : (
        <Card style={{ gap: 8 }}>
          <Title>Spending something to get back?</Title>
          <Muted>A work trip, an award lunch, a client dinner. Start a claim and everything you add on this Work side goes on it. When you’re done, one tap makes the claim with your receipts.</Muted>
          <Button title="💼  Start a claim" onPress={() => setStarting(true)} />
        </Card>
      )}

      <Button title="+  Add work spending" onPress={() => router.push('/add')} />

      <Label>Claims{owed ? ` · ${format(money(owed))} to get back` : ''}</Label>
      {claims.length ? (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {claims.map((c, i) => (
            <Pressable key={c.key} accessibilityRole="button" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: c.key } })} style={[st.claim, i > 0 && st.line]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.name}>{c.name}</Text>
                <Muted>{c.payer ? `For ${c.payer} · ` : ''}{c.dated ? `${niceDay(c.from)}${c.to !== c.from ? ` – ${niceDay(c.to)}` : ''} · ` : ''}{c.lines.length} {c.lines.length === 1 ? 'purchase' : 'purchases'}</Muted>
                <Text style={[st.status, c.paidAt ? { color: colours.accent } : null]}>{claimStatus(c)}</Text>
              </View>
              <Text style={st.name}>{format(money(c.totalPence))} ›</Text>
            </Pressable>
          ))}
        </Card>
      ) : <Card><Muted>No claims yet. Start one, or add work spending on this side.</Muted></Card>}
    </View>
  );
}

/** One open claim: its total, its spending by day with Work/Mine, and Close or Send. */
function OpenClaim({ trip, current }: { trip: Trip; current: boolean }) {
  const state = useAppState();
  const now = new Date();
  const days = tripDays(state, trip.id);
  const total = days.reduce((t, d) => t + d.workPence, 0);
  const [showDays, setShowDays] = useState(current);
  const [openDay, setOpenDay] = useState<string | null>(dayKey(now));
  const setWork = (id: string, work: boolean) => update((s) => ({ ...s, expenses: s.expenses.map((x) => (x.id === id ? setPurchaseWork(x, work) : x)) }));
  const started = dayLabel(trip.from, now);
  const since = trip.dated === false ? 'no dates' : `since ${/^(Today|Yesterday)$/.test(started) ? started.toLowerCase() : started}`;
  return (
    <Card style={{ gap: 6, borderColor: WORK_BLUE, backgroundColor: '#EAF2FB' }}>
      <Muted>💼 {trip.payer ? `For ${trip.payer} · ` : ''}{since}</Muted>
      <Title>{trip.name}</Title>
      <Text style={st.total}>{format(money(total))}</Text>
      <Muted>to claim so far{current ? ' · new work spending goes here' : ''}</Muted>
      {days.length ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showDays }} onPress={() => setShowDays(!showDays)} style={{ paddingVertical: 6 }}>
          <Text style={st.link}>{showDays ? 'Hide spending by day ▾' : 'Spending by day ▸'}</Text>
        </Pressable>
      ) : <Muted>Nothing on this claim yet.</Muted>}
      {showDays ? days.map((d) => {
        const opened = openDay === d.day;
        return (
          <View key={d.day} style={st.dayBox}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: opened }} onPress={() => setOpenDay(opened ? null : d.day)} style={st.dayHead}>
              <Text style={st.dayTitle}>{dayLabel(d.day, now)}</Text>
              <Text style={st.dayTitle}>{format(money(d.workPence))} {opened ? '▾' : '▸'}</Text>
            </Pressable>
            {opened ? d.expenses.map((e) => (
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
          </View>
        );
      }) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button title="Close claim" kind="plain" onPress={() => update((s) => endTrip(s, trip.id, new Date()))} /></View>
        <View style={{ flex: 1 }}><Button title="Send claim" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: `trip:${trip.id}` } })} /></View>
      </View>
    </Card>
  );
}

/** Start a claim: a name, who pays you back, and dates only if it's a trip. */
function StartClaim({ onDone }: { onDone: () => void }) {
  const now = new Date();
  const [name, setName] = useState('');
  const [payer, setPayer] = useState('');
  const [dated, setDated] = useState(false);
  const [from, setFrom] = useState(dayKey(now));
  const [picking, setPicking] = useState(false);
  return (
    <Card style={{ gap: 8 }}>
      <Title>Start a claim</Title>
      <Field label="What's it for?" placeholder="e.g. Manchester client visit, award lunch" value={name} onChangeText={setName} />
      <Field label="Who pays you back? (optional)" placeholder="e.g. Westminster Business School" value={payer} onChangeText={setPayer} />
      <View style={st.chips}>
        {PAYERS.map((p) => (
          <Pressable key={p} accessibilityRole="button" onPress={() => setPayer(p)} style={[st.chip, payer === p && st.chipOn]}>
            <Text style={[st.wmText, payer === p && { color: 'white' }]}>{p}</Text>
          </Pressable>
        ))}
      </View>
      <Label>Dates</Label>
      <View style={st.chips}>
        {([[false, 'No dates'], [true, 'It has dates, like a trip']] as const).map(([d, label]) => (
          <Pressable key={label} accessibilityRole="radio" accessibilityState={{ selected: dated === d }} onPress={() => setDated(d)} style={[st.chip, dated === d && st.chipOn]}>
            <Text style={[st.wmText, dated === d && { color: 'white' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {dated ? (
        <>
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
          <Muted>Started earlier? Purchases you already added from that day go on the claim; you can switch any back to Personal.</Muted>
        </>
      ) : <Muted>Anything you add on the Work side goes on it, whatever the date, until you close it.</Muted>}
      <Button title="Start claim" onPress={() => { update((s) => ({ ...startTrip(s, name, dated ? from : null, new Date(), payer), view: 'work' })); onDone(); }} />
      <Button title="Cancel" kind="plain" onPress={onDone} />
    </Card>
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
  link: { fontSize: 15, fontWeight: '600', color: WORK_BLUE },
  dayBox: { backgroundColor: colours.card, borderRadius: 10, paddingHorizontal: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  status: { fontSize: 13, color: colours.muted, fontWeight: '600' },
  wm: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  wmWork: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  wmMine: { backgroundColor: colours.muted, borderColor: colours.muted },
  wmText: { fontSize: 13, fontWeight: '600', color: colours.text },
});
