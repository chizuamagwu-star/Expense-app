import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { format, money } from '@/domain/money';
import { dayKey, dayTitle } from '@/domain/month';
import { claimsList, claimStatus, deleteClaim, endTrip, markPaid, markSent } from '@/domain/work';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { downloadExcel, downloadPack, downloadPdf, emailClaim, fullExports } from '@/services/claimFiles';
import { update, useAppState } from '@/state/store';

type Way = 'email' | 'pdf' | 'excel' | 'pack' | 'form';
const SEND_WAYS: [Way, string, string, string][] = ([
  ['email', '📧', 'Email it', 'The PDF attached, the message written for you'],
  ['pdf', '📄', 'Download PDF', 'Your work items, total, VAT and receipt photos'],
  ['excel', '📊', 'Excel file', 'One row per receipt, for expense software'],
  ['pack', '🗂️', 'Claim pack (zip)', 'Receipt photos named to match, plus the Excel file and PDF'],
  ['form', '📝', 'Fill in my school’s or company’s form', 'Upload their PDF form once, it’s filled in for you'],
] as [Way, string, string, string][]).filter(([w]) => fullExports || w === 'email' || w === 'excel');

const ADD_WAYS = [
  ['receipt', '🧾', 'Snap a receipt'],
  ['till-screen', '💳', 'Snap the till or card machine'],
  ['item-photo', '📦', 'Snap the item'],
  ['typed', '⌨️', 'Type it in'],
] as const;

/** One claim: what goes on it, the PDF and spreadsheet, and whether it's been paid back. */
export default function ClaimScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const state = useAppState();
  const c = claimsList(state, new Date()).find((x) => x.key === key);
  const [busy, setBusy] = useState<Way | null>(null);
  const [done, setDone] = useState('');
  const [name, setName] = useState(state.profile.name ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!c) return <Screen><Muted>This claim has nothing on it any more.</Muted><Button title="Back" kind="plain" onPress={() => router.back()} /></Screen>;
  const tripId = c.key.startsWith('trip:') ? c.key.slice(5) : null;

  async function send(way: Way) {
    if (!c) return;
    if (way === 'form') { router.push({ pathname: '/claim-form', params: { key: c.key } }); return; }
    setBusy(way); setDone('');
    const who = name.trim();
    try {
      if (way === 'email') {
        const r = await emailClaim(c, who);
        if (r !== 'cancelled') update((s) => markSent(s, c.key, new Date()));
        setDone(r === 'mailto' ? 'The PDF has downloaded and an email has opened with the message. Attach the PDF and send it.' : r === 'shared' ? 'Marked as sent.' : '');
      } else if (way === 'pdf') { if (await downloadPdf(c, who)) setDone('PDF downloaded.'); }
      else if (way === 'excel') { if (await downloadExcel(c)) setDone(fullExports ? 'Excel file downloaded.' : 'Shared.'); }
      else if (way === 'pack') { if (await downloadPack(c, who)) setDone('Claim pack downloaded. Unzip it to see the photos, Excel file and PDF.'); }
    } catch {
      setDone('Sorry, that didn’t work. Try again, or try another way.');
    } finally { setBusy(null); }
  }
  const saveName = () => update((s) => ({ ...s, profile: { ...s.profile, name: name.trim() } }));

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Claim' }} />
      <Card style={{ gap: 4 }}>
        <Muted>{c.name}{c.payer ? ` · for ${c.payer}` : ''}</Muted>
        <Text style={st.total}>{format(money(c.totalPence))}</Text>
        <Muted>to get back · {c.lines.length} {c.lines.length === 1 ? 'purchase' : 'purchases'}{c.personalPence ? ` · ${format(money(c.personalPence))} was yours, not claimed` : ''}</Muted>
        <Text style={[st.status, c.paidAt ? { color: colours.accent } : null]}>{claimStatus(c)}</Text>
      </Card>

      {c.ongoing && tripId ? (
        <>
          <Label>{c.lines.length ? 'Add more spending' : 'Now add your spending'}</Label>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {ADD_WAYS.map(([mode, icon, title], i) => (
              <Pressable key={mode} accessibilityRole="button" onPress={() => router.push({ pathname: '/add', params: { claim: tripId, mode } })} style={[st.row, i > 0 && st.line]}>
                <Text style={{ fontSize: 22 }}>{icon}</Text>
                <Text style={[st.name, { flex: 1 }]}>{title}</Text>
                <Text style={st.name}>›</Text>
              </Pressable>
            ))}
          </Card>
          <Muted>Snapping lets you take a photo or choose one from your gallery.</Muted>
        </>
      ) : null}

      <Label>On this claim</Label>
      {c.lines.length ? (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {c.lines.map((l, i) => (
            <Pressable key={l.expense.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/expense/[id]', params: { id: l.expense.id } })} style={[st.row, i > 0 && st.line]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.name}>{merchantName(l.expense)}</Text>
                <Muted>{dayTitle(new Date(`${dayKey(new Date(l.expense.occurredAt))}T12:00:00Z`))}{(l.expense.photoCount ?? 0) > 0 ? ' · 🧾 receipt' : ''}</Muted>
                {l.personalCount ? <Muted>{l.personalCount} {l.personalCount === 1 ? 'item' : 'items'} yours ({format(money(l.personalPence))}), not claimed</Muted> : null}
              </View>
              <Text style={st.name}>{format(money(l.workPence))} ›</Text>
            </Pressable>
          ))}
        </Card>
      ) : <Card><Muted>Nothing on this claim yet.</Muted></Card>}
      <Muted>Tap a purchase to switch items between Work and Mine.</Muted>

      {c.ongoing && tripId ? (
        <Button title="Close claim" kind="plain" onPress={() => update((s) => endTrip(s, tripId, new Date()))} />
      ) : null}
      {c.lines.length ? (
        <>
          <Label>Send it</Label>
          <Field label="Your name (goes on the claim)" placeholder="e.g. Chi Amagwu" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} autoComplete="name" />
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {SEND_WAYS.map(([way, icon, title, sub], i) => (
              <Pressable key={way} accessibilityRole="button" disabled={!!busy} onPress={() => { saveName(); void send(way); }} style={[st.row, i > 0 && st.line, busy && busy !== way ? { opacity: 0.4 } : null]}>
                <Text style={{ fontSize: 22 }}>{icon}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={st.name}>{busy === way ? 'Making it…' : title}</Text>
                  <Muted>{sub}</Muted>
                </View>
                <Text style={st.name}>›</Text>
              </Pressable>
            ))}
          </Card>
          {done ? <Text style={st.done}>{done}</Text> : null}
          <Muted>Only work items are listed; your own items stay private. Everything is made on this device.</Muted>
          {!c.sentAt ? <Button title="Mark as sent" kind="plain" onPress={() => update((s) => markSent(s, c.key, new Date()))} /> : null}
        </>
      ) : null}

      {c.sentAt ? (
        <Button title={c.paidAt ? 'Not paid back yet' : '✓  Mark as paid back'} kind={c.paidAt ? 'plain' : 'primary'} onPress={() => update((s) => markPaid(s, c.key, !c.paidAt, new Date()))} />
      ) : null}
      {confirmDelete ? (
        <Card style={{ gap: 8, borderColor: colours.danger }}>
          <Title>Delete this claim?</Title>
          <Muted>Its purchases stay, and go back to your Personal spending.</Muted>
          <Button title="Yes, delete the claim" onPress={() => { update((s) => deleteClaim(s, c.key)); router.back(); }} />
          <Button title="Keep it" kind="plain" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={{ alignItems: 'center', padding: 10 }}>
          <Text style={{ color: colours.danger, fontSize: 15, fontWeight: '600' }}>Delete claim</Text>
        </Pressable>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  total: { fontSize: 32, fontWeight: '700', color: colours.text },
  status: { fontSize: 14, color: colours.muted, fontWeight: '600', paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  done: { fontSize: 14, color: colours.accent, fontWeight: '600' },
});
