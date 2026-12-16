import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import {
  COMMON_CURRENCIES, EXPENSE_TYPES, expenseTypeOf, foreignLabel, kindOf, sectionOf, setExpenseType, setForeign, setGuests, setKind,
  setTravel, typeLabel, WORK_KINDS, workKind,
} from '@/domain/claimSections';
import { format, money } from '@/domain/money';
import { dayKey } from '@/domain/month';
import { Expense } from '@/domain/types';
import { Card, Muted } from '@/components/ui';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { poundsPer } from '@/services/rates';
import { update } from '@/state/store';

/**
 * On a work purchase: one question, "What was it?", which decides where it goes on the claim form. The app guesses;
 * From/To only for journeys, guests only for a meal with guests, currency under More. Nothing is compulsory.
 */
export function ClaimFormDetails({ e }: { e: Expense }) {
  const kind = kindOf(e);
  const k = workKind(kind);
  const [picking, setPicking] = useState(false);
  const [types, setTypes] = useState(false);
  const [more, setMore] = useState(false);
  const [fx, setFx] = useState(false);
  if (!e.isWork || sectionOf(e) === 'mileage') return null;
  const hasRoute = !!(e.travel?.from || e.travel?.to);
  return (
    <Card style={{ gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Change what it was" onPress={() => setPicking(!picking)} style={st.row}>
        <View style={{ flex: 1 }}>
          <Text style={st.small}>What was it?</Text>
          <Text style={st.h}>{k.label}</Text>
        </View>
        <Text style={st.link}>{picking ? 'Close' : 'Change ›'}</Text>
      </Pressable>
      {picking ? (
        <View style={st.chips}>
          {WORK_KINDS.map((x) => <Chip key={x.key} on={kind === x.key} label={x.label} onPress={() => { update((s) => setKind(s, e.id, x.key)); setPicking(false); }} />)}
        </View>
      ) : null}

      {k.journey ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Input label="From" value={e.travel?.from ?? ''} placeholder="Optional" onSave={(from) => update((s) => setTravel(s, e.id, { from }))} />
            <Input label="To" value={e.travel?.to ?? ''} placeholder="Optional" onSave={(to) => update((s) => setTravel(s, e.id, { to }))} />
          </View>
          {hasRoute ? <Toggle label="Return journey" on={!!e.travel?.returnTrip} onChange={(v) => update((s) => setTravel(s, e.id, { returnTrip: v }))} /> : null}
        </>
      ) : null}

      {kind === 'other' ? (
        <>
          <Pressable accessibilityRole="button" onPress={() => setTypes(!types)}>
            <Text style={st.link}>Type on the form: {typeLabel(expenseTypeOf(e))} {types ? '⌃' : '⌄'}</Text>
          </Pressable>
          {types ? (
            <View style={st.chips}>
              {EXPENSE_TYPES.filter((t) => t !== 'HOTEL / SUBSISTENCE').map((t) => <Chip key={t} on={expenseTypeOf(e) === t} label={typeLabel(t)} onPress={() => { update((s) => setExpenseType(s, e.id, t)); setTypes(false); }} />)}
            </View>
          ) : null}
        </>
      ) : null}

      {kind === 'guests' ? <Guests e={e} /> : null}

      {e.foreign ? (
        <Muted>Paid {foreignLabel(e.foreign)}, claimed as {format(money(e.amountPence))}. <Text style={st.link} onPress={() => setFx(true)}>Change</Text></Muted>
      ) : more && !fx ? (
        <Pressable accessibilityRole="button" onPress={() => setFx(true)}><Text style={st.link}>Paid in another currency?</Text></Pressable>
      ) : !fx ? (
        <Pressable accessibilityRole="button" onPress={() => setMore(true)}><Text style={st.more}>More ›</Text></Pressable>
      ) : null}
      {fx ? <Foreign e={e} onDone={() => { setFx(false); setMore(false); }} /> : null}
    </Card>
  );
}

function Guests({ e }: { e: Expense }) {
  const g = e.guests ?? { name: '', organisation: '', count: 2, nonStaff: true };
  const save = (p: Partial<typeof g>) => update((s) => setGuests(s, e.id, { ...g, ...p }));
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input label="Main guest" value={g.name} placeholder="e.g. Dr Ada Obi" onSave={(name) => save({ name })} />
        <Input label="Their organisation" value={g.organisation} placeholder="e.g. UCL" onSave={(organisation) => save({ organisation })} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={st.body}>People there, with you</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Fewer people" onPress={() => save({ count: Math.max(2, g.count - 1) })} style={st.step}><Text style={st.stepText}>−</Text></Pressable>
        <Text style={[st.h, { minWidth: 24, textAlign: 'center' }]}>{g.count}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="More people" onPress={() => save({ count: g.count + 1 })} style={st.step}><Text style={st.stepText}>+</Text></Pressable>
      </View>
      <Toggle label="Someone from outside your organisation was there" on={g.nonStaff} onChange={(nonStaff) => save({ nonStaff })} />
      <Muted>This makes it Entertainment on the claim, which forms and HMRC ask for.</Muted>
    </View>
  );
}

function Foreign({ e, onDone }: { e: Expense; onDone: () => void }) {
  const [cur, setCur] = useState(e.foreign?.currency ?? 'EUR');
  const [amount, setAmount] = useState(e.foreign ? (e.foreign.amountMinor / 100).toFixed(2) : (e.amountPence / 100).toFixed(2));
  const [rate, setRate] = useState('');
  const [looking, setLooking] = useState(true);
  const day = dayKey(new Date(e.occurredAt));
  const lookUp = (c: string) => poundsPer(c, day).then((r) => { setRate(r ? r.toFixed(4) : ''); setLooking(false); });
  useEffect(() => { void lookUp(cur); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (c: string) => { setCur(c); setLooking(true); setRate(''); void lookUp(c); };
  const minor = Math.round(parseFloat(amount.replace(/,/g, '')) * 100);
  const r = parseFloat(rate);
  const ok = minor > 0 && r > 0;
  return (
    <View style={{ gap: 8 }}>
      <View style={st.chips}>{COMMON_CURRENCIES.map((c) => <Chip key={c} on={cur === c} label={c} onPress={() => pick(c)} />)}</View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input key={`a${cur}`} label={`Amount in ${cur}`} value={amount} onSave={setAmount} keyboard="decimal-pad" live />
        <Input key={`r${cur}${looking}`} label="£ for 1" value={rate} placeholder={looking ? 'Looking up…' : 'e.g. 0.85'} onSave={setRate} keyboard="decimal-pad" live />
      </View>
      <Muted>{ok ? `${amount} ${cur} = ${format(money(Math.round(minor * r)))}` : looking ? `Getting the ${day} rate…` : 'Type the rate from your bank statement, or the day’s rate.'}{rate && !looking ? ' (rate for that day, from the European Central Bank)' : ''}</Muted>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Text style={[st.link, !ok && { opacity: 0.4 }]} onPress={() => { if (ok) { update((s) => setForeign(s, e.id, cur, minor, r)); onDone(); } }}>Save</Text>
        <Text style={st.link} onPress={onDone}>Cancel</Text>
      </View>
    </View>
  );
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[st.chip, on && st.chipOn]}>
      <Text style={[st.chipText, on && { color: 'white' }]}>{label}</Text>
    </Pressable>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={[st.body, { flex: 1 }]}>{label}</Text>
      <Switch value={on} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/** A small text box that saves when you leave it (or as you type, with live). */
function Input({ label, value, placeholder, onSave, keyboard, live }: { label: string; value: string; placeholder?: string; onSave: (v: string) => void; keyboard?: 'decimal-pad'; live?: boolean }) {
  const [v, setV] = useState(value);
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={st.small}>{label}</Text>
      <TextInput value={v} placeholder={placeholder} placeholderTextColor={colours.muted} keyboardType={keyboard} accessibilityLabel={label}
        onChangeText={(t) => { setV(t); if (live) onSave(t); }} onBlur={() => { if (!live && v !== value) onSave(v.trim()); }} style={st.input} />
    </View>
  );
}

const st = StyleSheet.create({
  h: { fontSize: 15, fontWeight: '700', color: colours.text },
  body: { fontSize: 15, color: colours.text },
  small: { fontSize: 12, color: colours.muted, fontWeight: '600' },
  link: { fontSize: 15, color: WORK_BLUE, fontWeight: '600' },
  more: { fontSize: 14, color: colours.muted, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: colours.line, backgroundColor: 'white' },
  chipOn: { backgroundColor: WORK_BLUE, borderColor: WORK_BLUE },
  chipText: { fontSize: 13, color: colours.text },
  input: { borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, color: colours.text, backgroundColor: 'white' },
  step: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colours.line, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
  stepText: { fontSize: 18, color: colours.text },
});
