import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { format, money } from '@/domain/money';
import { dayKey, dayTitle } from '@/domain/month';
import { claimCsv, claimHtml, claimsList, claimStatus, deleteTrip, endTrip, markPaid, markSent } from '@/domain/work';
import { Button, Card, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { downloadClaimCsv, openClaimPdf } from '@/services/claimExport';
import { getPhotos } from '@/services/photos';
import { update, useAppState } from '@/state/store';

/** One claim: what goes on it, the PDF and spreadsheet, and whether it's been paid back. */
export default function ClaimScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const state = useAppState();
  const c = claimsList(state, new Date()).find((x) => x.key === key);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!c) return <Screen><Muted>This claim has nothing on it any more.</Muted><Button title="Back" kind="plain" onPress={() => router.back()} /></Screen>;
  const tripId = c.key.startsWith('trip:') ? c.key.slice(5) : null;

  async function makePdf() {
    if (!c) return;
    setBusy(true);
    try {
      const photos = await getPhotos(c.lines.map((l) => l.expense.id));
      if (await openClaimPdf(claimHtml(c, photos, null))) update((s) => markSent(s, c.key, new Date()));
    } finally { setBusy(false); }
  }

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
        <Button title="Close claim" onPress={() => update((s) => endTrip(s, tripId, new Date()))} />
      ) : null}
      <Button title={busy ? 'Making the PDF…' : c.sentAt ? '📄  Make the PDF again' : '📄  Send claim (make PDF)'} disabled={busy || !c.lines.length} onPress={makePdf} />
      <Muted>Only the work items are listed. Your receipt photos are added as evidence. Save it as a PDF, then email it to your manager or finance.</Muted>
      <Button title="Download spreadsheet" kind="plain" disabled={!c.lines.length} onPress={() => downloadClaimCsv(c.name, claimCsv(c))} />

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
      ) : <Card><Muted>Nothing on this claim yet. Work spending you add while it’s open appears here.</Muted></Card>}
      <Muted>Tap a purchase to switch items between Work and Mine.</Muted>

      {c.sentAt ? (
        <Button title={c.paidAt ? 'Not paid back yet' : '✓  Mark as paid back'} kind={c.paidAt ? 'plain' : 'primary'} onPress={() => update((s) => markPaid(s, c.key, !c.paidAt, new Date()))} />
      ) : null}
      {tripId ? (confirmDelete ? (
        <Card style={{ gap: 8, borderColor: colours.danger }}>
          <Title>Delete this claim?</Title>
          <Muted>Its purchases stay, but go back to being your own spending.</Muted>
          <Button title="Yes, delete the claim" onPress={() => { update((s) => deleteTrip(s, tripId)); router.back(); }} />
          <Button title="Keep it" kind="plain" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={{ alignItems: 'center', padding: 10 }}>
          <Text style={{ color: colours.danger, fontSize: 15, fontWeight: '600' }}>Delete claim</Text>
        </Pressable>
      )) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  total: { fontSize: 32, fontWeight: '700', color: colours.text },
  status: { fontSize: 14, color: colours.muted, fontWeight: '600', paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
});
