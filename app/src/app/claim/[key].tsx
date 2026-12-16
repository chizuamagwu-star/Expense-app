import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';

import { duplicatesIn, duplicateText } from '@/domain/duplicates';
import { noVatNumber } from '@/domain/vat';
import { claimsList, claimStatus, deleteClaim, endTrip, markPaid, markSent, missingPhotos } from '@/domain/work';
import { Button, Card, Label, Muted, Screen, Title } from '@/components/ui';
import { ApprovalCard, ClaimDetails, ClaimLines, ClaimMoney } from '@/components/ClaimParts';
import { colours } from '@/components/theme';
import { downloadExcel, downloadPack, downloadPdf, emailClaim, fullExports } from '@/services/claimFiles';
import { downloadE1 } from '@/services/e1File';
import { update, useAppState } from '@/state/store';

type Way = 'approve' | 'email' | 'pdf' | 'excel' | 'pack' | 'e1' | 'form';
const SEND_WAYS: [Way, string, string, string][] = ([
  ['approve', '✅', 'Send for approval', 'A private link: your approver opens it in a browser and taps Approve'],
  ['email', '📧', 'Email it', 'The PDF attached, the message written for you'],
  ['pdf', '📄', 'Download PDF', 'Your work items, total, VAT and receipt photos'],
  ['excel', '📊', 'Excel file', 'One row per receipt, for expense software'],
  ['pack', '🗂️', 'Claim pack (zip)', 'Receipt photos named to match, plus the Excel file and PDF'],
  ['e1', '🏛️', 'Imperial E1 form (Excel)', 'Imperial College’s own expense form, every line filled in'],
  ['form', '📝', 'Fill in my school’s or company’s form', 'Upload their PDF form once, it’s filled in for you'],
] as [Way, string, string, string][]).filter(([w]) => fullExports || w === 'approve' || w === 'email' || w === 'excel');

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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [sendY, setSendY] = useState(0);
  const sendRef = useRef<ComponentRef<typeof View>>(null);
  /** "Ready to send ›": jump down to the Send it options. On the website the section scrolls itself into view. */
  function toSend() {
    const el = sendRef.current as unknown as { scrollIntoView?: (o: object) => void } | null;
    if (el?.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else scroll.current?.scrollTo({ y: Math.max(0, sendY - 12), animated: true });
  }
  if (!c) return <Screen scrollRef={scroll}><Muted>This claim has nothing on it any more.</Muted><Button title="Back" kind="plain" onPress={() => router.back()} /></Screen>;
  const noPhoto = missingPhotos(c);
  const dups = c.paidAt ? [] : duplicatesIn(c, claimsList(state, new Date()));
  const tripId = c.key.startsWith('trip:') ? c.key.slice(5) : null;
  const noVat = c.lines.filter((l) => noVatNumber(l.expense)).length;

  async function send(way: Way) {
    if (!c) return;
    if (way === 'approve') { router.push({ pathname: '/send-approval', params: { key: c.key } }); return; }
    if (way === 'form') { router.push({ pathname: '/claim-form', params: { key: c.key } }); return; }
    setBusy(way); setDone('');
    const who = state.profile.claimant?.fullName || state.profile.name || '';
    try {
      if (way === 'email') {
        const r = await emailClaim(c, who);
        if (r !== 'cancelled') update((s) => markSent(s, c.key, new Date()));
        setDone(r === 'mailto' ? 'The PDF has downloaded and an email has opened with the message. Attach the PDF and send it.' : r === 'shared' ? 'Marked as sent.' : '');
      } else if (way === 'pdf') { if (await downloadPdf(c, who)) setDone('PDF downloaded.'); }
      else if (way === 'excel') { if (await downloadExcel(c)) setDone(fullExports ? 'Excel file downloaded.' : 'Shared.'); }
      else if (way === 'e1') { const n = await downloadE1(c, state.profile); if (n) setDone(n > 1 ? `E1 downloaded: ${n} forms in a zip, because there were more lines than one form holds.` : 'E1 downloaded. Check it, then sign and send it with your receipts.'); }
      else if (way === 'pack') { if (await downloadPack(c, who)) setDone('Claim pack downloaded. Unzip it to see the photos, Excel file and PDF.'); }
    } catch {
      setDone('Sorry, that didn’t work. Try again, or try another way.');
    } finally { setBusy(null); }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Claim' }} />
      <ApprovalCard c={c} />
      <Card style={{ gap: 12 }}>
        <Muted>{c.name}{c.payer ? ` · ${c.payer}` : ''}</Muted>
        <ClaimMoney c={c} />
        <View style={st.footRow}>
          <Text style={st.foot}>{c.lines.length} {c.lines.length === 1 ? 'purchase' : 'purchases'}</Text>
          {!c.sentAt && !c.paidAt && c.lines.length ? (
            <Pressable accessibilityRole="button" onPress={toSend}>
              <Text style={st.go}>{c.ongoing ? 'Send it ›' : 'Ready to send ›'}</Text>
            </Pressable>
          ) : <Text style={[st.status, c.paidAt ? { color: colours.accent } : null]}>{claimStatus(c, new Date())}</Text>}
        </View>
        {!c.sentAt && noPhoto.length ? (
          <Text style={st.warn}>⚠️ {noPhoto.length === 1 ? `1 purchase has no receipt photo (${merchantName(noPhoto[0].expense)})` : `${noPhoto.length} purchases have no receipt photo`}. Finance teams often send claims back for this.</Text>
        ) : null}
        {dups.map((d) => (
          <Text key={d.line.expense.id} style={st.dup}>⚠️ Possible duplicate: {duplicateText(d)}. Remove one if it was added twice.</Text>
        ))}
        {noVat ? <Text style={st.noVat}>{noVat === 1 ? '1 receipt shows' : `${noVat} receipts show`} no VAT number, so finance can’t reclaim the VAT on {noVat === 1 ? 'it' : 'them'}. It can still be paid back.</Text> : null}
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
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/mileage', params: { claim: c.key } })} style={[st.row, st.line]}>
              <Text style={{ fontSize: 22 }}>🚗</Text>
              <Text style={[st.name, { flex: 1 }]}>I drove (mileage)</Text>
              <Text style={st.name}>›</Text>
            </Pressable>
          </Card>
          <Muted>Snapping lets you take a photo or choose one from your gallery.</Muted>
        </>
      ) : null}

      <Label>On this claim</Label>
      {c.lines.length ? (
        <ClaimLines c={c} />
      ) : <Card><Muted>Nothing on this claim yet.</Muted></Card>}
      <Muted>Tap a purchase to switch items between Work and Mine, or change where it goes on the form.</Muted>
      <ClaimDetails c={c} state={state} />
      <Pressable accessibilityRole="button" onPress={() => router.push('/claimant')} style={st.who}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.name}>{state.profile.claimant?.fullName || state.profile.name || 'Add your name'}</Text>
          <Muted>{state.profile.claimant?.fullName || state.profile.name ? 'Your details for claim forms' : 'It goes on the claim, with your staff number and, for students and visitors, bank details'}</Muted>
        </View>
        <Text style={st.name}>›</Text>
      </Pressable>

      {c.ongoing && tripId ? (
        <Button title="Close claim" kind="plain" onPress={() => update((s) => endTrip(s, tripId, new Date()))} />
      ) : null}
      {c.lines.length ? (
        <View ref={sendRef} style={{ gap: 12 }} onLayout={(ev) => setSendY(ev.nativeEvent.layout.y)}>
          <Label>Send it</Label>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {SEND_WAYS.map(([way, icon, title, sub], i) => (
              <Pressable key={way} accessibilityRole="button" disabled={!!busy} onPress={() => { void send(way); }} style={[st.row, i > 0 && st.line, busy && busy !== way ? { opacity: 0.4 } : null]}>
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
        </View>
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
  footRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  go: { fontSize: 15, fontWeight: '700', color: colours.accent },
  dup: { fontSize: 13, color: colours.danger, backgroundColor: colours.dangerSoft, borderRadius: 10, padding: 10, overflow: 'hidden' },
  noVat: { fontSize: 13, color: colours.muted, marginTop: 4 },
  warn: { fontSize: 13, color: colours.warn, backgroundColor: colours.warnSoft, borderRadius: 10, padding: 10, overflow: 'hidden' },
  foot: { fontSize: 14, color: colours.muted },
  status: { fontSize: 14, color: colours.muted, fontWeight: '600', paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: 'white', borderWidth: StyleSheet.hairlineWidth, borderColor: colours.line },
  done: { fontSize: 14, color: colours.accent, fontWeight: '600' },
});
