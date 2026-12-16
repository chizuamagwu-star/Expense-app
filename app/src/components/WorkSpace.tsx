import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { format, money } from '@/domain/money';
import { dayKey, dayLabel, shiftDay } from '@/domain/month';
import { Claim, claimsList, claimStage, deleteClaim, startTrip } from '@/domain/work';
import { Button, Card, Field, Label, Muted, Title } from '@/components/ui';
import { DayPicker } from '@/components/RangePicker';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { getState, update, useAppState } from '@/state/store';

const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const PAYERS = ['School', 'Company', 'Student union'];

/** The Work side: one way in ("Start a work claim"), then your claims. Spending is added from inside a claim. */
export function WorkSpace() {
  const state = useAppState();
  const now = new Date();
  const claims = claimsList(state, now);
  const [starting, setStarting] = useState(false);
  const owed = claims.filter((c) => !c.paidAt).reduce((t, c) => t + c.totalPence, 0);
  const [editing, setEditing] = useState(false);

  return (
    <View style={{ gap: 14 }}>
      {starting ? <StartClaim onCancel={() => setStarting(false)} /> : (
        <Button title="💼  Start a work claim" onPress={() => setStarting(true)} />
      )}
      {!claims.length && !starting ? (
        <Card><Muted>A work trip, an award lunch, a client dinner: start a claim, add your receipts to it, and send it in one tap when you’re done.</Muted></Card>
      ) : null}
      {claims.length ? (
        <>
          <View style={st.listHead}>
            <Label>Claims{owed ? ` · ${format(money(owed))} to get back` : ''}</Label>
            <Pressable accessibilityRole="button" onPress={() => setEditing(!editing)} hitSlop={8}>
              <Text style={st.edit}>{editing ? 'Done' : 'Edit'}</Text>
            </Pressable>
          </View>
          <ClaimRows list={claims} editing={editing} />
        </>
      ) : null}
      {claims.length ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/backup')}>
          <Text style={st.edit}>Back up my claims ›</Text>
          <Muted>{state.lastBackupAt ? `Last backup ${new Date(state.lastBackupAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'Kept only on this phone. No backup yet.'}</Muted>
        </Pressable>
      ) : null}
      {state.approvalsHandled?.length ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/approvals-handled')}>
          <Text style={st.edit}>Approvals I’ve handled ({state.approvalsHandled.length}) ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const TONES = {
  open: { bg: '#EAF2FB', fg: WORK_BLUE },
  ready: { bg: colours.amberSoft, fg: colours.amber },
  sent: { bg: colours.line, fg: colours.text },
  paid: { bg: '#E6F4EA', fg: colours.accent },
};

function ClaimRows({ list, editing }: { list: Claim[]; editing: boolean }) {
  const now = new Date();
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <Card style={{ gap: 0, paddingVertical: 2 }}>
      {list.map((c, i) => {
        const stage = claimStage(c, now);
        return (
          <View key={c.key} style={i > 0 && st.line}>
            <View style={st.claim}>
              {editing ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${c.name}`} onPress={() => setAsking(asking === c.key ? null : c.key)} hitSlop={8}>
                  <Text style={{ fontSize: 20 }}>🗑</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" disabled={editing} onPress={() => router.push({ pathname: '/claim/[key]', params: { key: c.key } })} style={st.claimMain}>
                <Text style={{ fontSize: 22 }}>{c.key.startsWith('month:') ? '🗂️' : c.dated ? '🧳' : '📍'}</Text>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={st.name}>{c.name}</Text>
                  <Muted>{c.payer ? `For ${c.payer} · ` : ''}{c.dated ? `${niceDay(c.from)}${c.to !== c.from ? ` – ${niceDay(c.to)}` : ''} · ` : ''}{c.lines.length} {c.lines.length === 1 ? 'purchase' : 'purchases'}</Muted>
                  <View style={[st.tag, { backgroundColor: TONES[stage.tone].bg }]}><Text style={[st.tagText, { color: TONES[stage.tone].fg }]}>{stage.label}</Text></View>
                </View>
                <Text style={st.name}>{format(money(c.totalPence))}{editing ? '' : ' ›'}</Text>
              </Pressable>
            </View>
            {asking === c.key ? (
              <View style={st.ask}>
                <Text style={st.name}>Delete “{c.name}”?</Text>
                <Muted>Its purchases stay, and go back to your Personal spending.</Muted>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}><Button title="Keep it" kind="plain" onPress={() => setAsking(null)} /></View>
                  <View style={{ flex: 1 }}><Button title="Delete" onPress={() => { update((s) => deleteClaim(s, c.key)); setAsking(null); }} /></View>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

/** Start a work claim: what kind (trip or around town), then a name and who pays you back. Opens the claim to add spending. */
function StartClaim({ onCancel }: { onCancel: () => void }) {
  const now = new Date();
  const [kind, setKind] = useState<'trip' | 'local' | null>(null);
  const [name, setName] = useState('');
  const [payer, setPayer] = useState('');
  const [from, setFrom] = useState(dayKey(now));
  const [picking, setPicking] = useState(false);

  if (!kind) {
    return (
      <View style={{ gap: 10 }}>
        <Title>What kind of claim?</Title>
        {([['trip', '🧳', 'Work trip', 'You travelled, like Leeds or Paris. Has dates.'], ['local', '📍', 'Around town', 'You’re still local: an award lunch, a client dinner, a taxi to an event.']] as const).map(([k, icon, title, detail]) => (
          <Pressable key={k} accessibilityRole="button" onPress={() => setKind(k)}>
            <Card style={st.kind}>
              <Text style={{ fontSize: 30 }}>{icon}</Text>
              <View style={{ flex: 1 }}><Title>{title}</Title><Muted>{detail}</Muted></View>
              <Text style={st.chev}>›</Text>
            </Card>
          </Pressable>
        ))}
        <Button title="Cancel" kind="plain" onPress={onCancel} />
      </View>
    );
  }

  function start() {
    update((s) => ({ ...startTrip(s, name || (kind === 'trip' ? 'Work trip' : 'Work claim'), kind === 'trip' ? from : null, new Date(), payer), view: 'work' }));
    const id = getState().addTo;
    onCancel();
    if (id) router.push({ pathname: '/claim/[key]', params: { key: `trip:${id}` } });
  }

  return (
    <Card style={{ gap: 8 }}>
      <Title>{kind === 'trip' ? '🧳 Work trip' : '📍 Around town'}</Title>
      <Field label="What's it for?" placeholder={kind === 'trip' ? 'e.g. Manchester client visit' : 'e.g. Award lunch'} value={name} onChangeText={setName} />
      <Field label="Who pays you back? (optional)" placeholder="e.g. Westminster Business School" value={payer} onChangeText={setPayer} />
      <View style={st.chips}>
        {PAYERS.map((p) => (
          <Pressable key={p} accessibilityRole="button" onPress={() => setPayer(p)} style={[st.chip, payer === p && st.chipOn]}>
            <Text style={[st.wmText, payer === p && { color: 'white' }]}>{p}</Text>
          </Pressable>
        ))}
      </View>
      {kind === 'trip' ? (
        <>
          <Label>Trip started</Label>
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
        </>
      ) : null}
      <Button title="Start claim and add spending" onPress={start} />
      <Button title="Back" kind="plain" onPress={() => setKind(null)} />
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
  kind: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  chev: { fontSize: 22, color: colours.muted },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  edit: { fontSize: 15, fontWeight: '600', color: colours.accent },
  claimMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  tagText: { fontSize: 12, fontWeight: '700' },
  ask: { gap: 6, paddingBottom: 12 },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  status: { fontSize: 13, color: colours.muted, fontWeight: '600' },
  wm: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  wmWork: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  wmMine: { backgroundColor: colours.muted, borderColor: colours.muted },
  wmText: { fontSize: 13, fontWeight: '600', color: colours.text },
});
