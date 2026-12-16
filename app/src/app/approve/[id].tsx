import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApprovalLine, sectionLabel } from '@/domain/approval';
import { format, money } from '@/domain/money';
import { Button, Card, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { ApprovalView, decideApproval, viewApproval } from '@/services/approvals';
import { isOwnApproval } from '@/domain/approvalRecord';
import { getState, update, useAppState } from '@/state/store';
import { handledFrom, recordHandled } from '@/domain/approvalLog';

const gbp = (p: number) => format(money(p));
const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The approver's page: opened from a link, no app or account. Shows the claim and receipts; Approve or Send back. */
export default function ApproveScreen() {
  const { id, t } = useLocalSearchParams<{ id: string; t?: string }>();
  const [view, setView] = useState<ApprovalView | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState(() => getState().approverName ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [big, setBig] = useState<string | null>(null);
  const own = isOwnApproval(useAppState().claims, id ?? '');
  useEffect(() => { if (id && t) viewApproval(id, t).then(setView, () => setFailed(true)); }, [id, t]);

  async function decide(d: 'approved' | 'sentBack') {
    if (!id || !t || !view) return;
    setBusy(true);
    try {
      const r = await decideApproval(id, t, d, note.trim(), name.trim());
      const at = new Date();
      setView({ ...view, status: r.status, note: note.trim() || null, approverName: name.trim() || null, decidedAt: at.toISOString() });
      // Kept on this phone for the approver's own record, long after the server deletes the claim.
      update((s) => recordHandled(s, handledFrom(id, view.claim, r.status, note.trim(), name.trim(), at)));
    }
    catch { setFailed(true); } finally { setBusy(false); }
  }

  if (failed || (!t && id)) return <Screen><Stack.Screen options={{ title: 'Expense claim' }} /><Card><Title>This link doesn’t work</Title><Muted>It may have expired (claims are deleted 30 days after they’re answered) or been withdrawn. Ask the person to send it again.</Muted></Card></Screen>;
  if (!view) return <Screen><Stack.Screen options={{ title: 'Expense claim' }} /><Muted>Opening the claim…</Muted></Screen>;
  const c = view.claim;
  const groups = (['travel', 'mileage', 'entertainment', 'other'] as const).map((k) => ({ k, lines: c.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.section === k) })).filter((g) => g.lines.length);
  const photosFor = (i: number) => (c.photoLines ?? []).map((line, n) => (line === i ? view.photos[n] : null)).filter((x): x is string => !!x);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Expense claim to approve' }} />
      <Card style={{ gap: 4 }}>
        <Muted>{c.claimant || 'Someone'}{c.staffId ? ` (${c.staffId})` : ''} asks you to approve</Muted>
        <Title>{c.purpose}</Title>
        <Text style={st.total}>{gbp(c.totalPence)}</Text>
        <Muted>{c.dated ? `${niceDay(c.from)}${c.to !== c.from ? ` to ${niceDay(c.to)}` : ''} · ` : ''}{c.lines.length} {c.lines.length === 1 ? 'item' : 'items'}{c.payer ? ` · to ${c.payer}` : ''}</Muted>
        {c.vatPence ? <Muted>Includes VAT of {gbp(c.vatPence)}</Muted> : null}
        {c.advancePence ? <Muted>Advance given {gbp(c.advancePence)} · {c.handBackPence ? `${gbp(c.handBackPence)} to be handed back` : `${gbp(c.owedPence)} still owed`}</Muted> : null}
        {c.costCentre || c.project ? <Muted>{[c.costCentre ? `Cost centre ${c.costCentre}` : '', c.project ? `Project ${c.project}` : ''].filter(Boolean).join(' · ')}</Muted> : null}
        {c.abroad ? <Muted>Travel outside the UK/EU</Muted> : null}
      </Card>

      {view.status !== 'waiting' ? (
        <Card style={{ gap: 4, borderColor: view.status === 'approved' ? colours.accent : colours.danger }}>
          <Title>{view.status === 'approved' ? '✓ Approved' : 'Sent back'}</Title>
          <Muted>{view.approverName ? `By ${view.approverName}` : ''}{view.decidedAt ? ` on ${new Date(view.decidedAt).toLocaleDateString('en-GB')}` : ''}{view.note ? `: “${view.note}”` : ''}</Muted>
          <Muted>{c.claimant || 'They'} can see this on their claim now. A copy is kept on this phone.</Muted>
          <Text style={st.link} onPress={() => router.push('/approvals-handled')}>Approvals I’ve handled ›</Text>
        </Card>
      ) : null}

      {groups.map((g) => {
        const s = sectionLabel(g.k);
        return (
          <View key={g.k} style={{ gap: 6 }}>
            <View style={st.head}><Text style={st.headText}>{s.icon} {s.label.toUpperCase()}</Text><Text style={st.headText}>{gbp(g.lines.reduce((x, { l }) => x + l.claimedPence, 0))}</Text></View>
            <Card style={{ gap: 0, paddingVertical: 2 }}>
              {g.lines.map(({ l, i }, n) => <Line key={i} l={l} photos={photosFor(i)} first={n === 0} onPhoto={setBig} />)}
            </Card>
          </View>
        );
      })}
      <Modal visible={!!big} transparent animationType="fade" onRequestClose={() => setBig(null)}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => setBig(null)} style={st.overlay}>
          {big ? <Image source={{ uri: big }} style={st.bigPhoto} resizeMode="contain" /> : null}
          <Text style={st.close}>✕  Close</Text>
        </Pressable>
      </Modal>

      {view.status === 'waiting' && own ? (
        <Card style={{ gap: 6, borderColor: colours.amber }}>
          <Title>This is your own claim</Title>
          <Muted>You made this link on this phone, so you can’t approve it here. Send the link to whoever approves your claims.</Muted>
        </Card>
      ) : null}
      {view.status === 'waiting' && !own ? (
        <Card style={{ gap: 8 }}>
          <Title>Your answer</Title>
          <TextInput placeholder="Your name" value={name} onChangeText={setName} style={st.input} placeholderTextColor={colours.muted} accessibilityLabel="Your name" />
          <TextInput placeholder="Note (needed if you send it back, e.g. “Please add the hotel receipt”)" value={note} onChangeText={setNote} style={[st.input, { minHeight: 70 }]} multiline placeholderTextColor={colours.muted} accessibilityLabel="Note" />
          <Button title={busy ? 'Saving…' : '✓  Approve'} disabled={busy} onPress={() => decide('approved')} />
          <Button title="Send back" kind="plain" disabled={busy || !note.trim()} onPress={() => decide('sentBack')} />
        </Card>
      ) : null}
      <Muted>Only the claim’s work items are shown. This page is deleted 30 days after it’s answered.</Muted>
    </Screen>
  );
}

function Line({ l, photos, first, onPhoto }: { l: ApprovalLine; photos: string[]; first: boolean; onPhoto: (u: string) => void }) {
  return (
    <View style={[st.row, !first && st.line]}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.name}>{l.shop}</Text>
          <Muted>{niceDay(l.day)}{l.foreign ? ` · ${l.foreign}` : ''}{l.vatPence ? ` · VAT ${gbp(l.vatPence)}` : ''}</Muted>
          {l.detail ? <Muted>{l.detail}</Muted> : null}
          {l.items.length ? <Muted>{l.items.join(', ')}</Muted> : null}
          {l.personalNote ? <Muted>{l.personalNote}</Muted> : null}
          {l.warning ? <Text style={st.warning}>⚠️ {l.warning}</Text> : null}
        </View>
        <Text style={st.name}>{gbp(l.claimedPence)}</Text>
      </View>
      {photos.length ? (
        <View style={{ flexDirection: 'row', gap: 8, paddingTop: 8 }}>
          {photos.map((u) => (
            <Pressable key={u} accessibilityRole="imagebutton" accessibilityLabel={`Receipt from ${l.shop}`} onPress={() => onPhoto(u)}>
              <Image source={{ uri: u }} style={st.thumb} />
            </Pressable>
          ))}
        </View>
      ) : <Muted>No receipt photo</Muted>}
    </View>
  );
}

const st = StyleSheet.create({
  warning: { fontSize: 13, fontWeight: '600', color: colours.danger },
  link: { fontSize: 14, fontWeight: '600', color: colours.accent, paddingTop: 4 },
  total: { fontSize: 32, fontWeight: '700', color: colours.text },
  head: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6 },
  headText: { fontSize: 13, fontWeight: '700', color: colours.muted, letterSpacing: 0.3 },
  row: { paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', padding: 16, gap: 14 },
  bigPhoto: { width: '100%', height: '85%' },
  close: { color: 'white', fontSize: 16, fontWeight: '700', paddingVertical: 8, paddingHorizontal: 18, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  thumb: { width: 64, height: 86, borderRadius: 6, borderWidth: 1, borderColor: colours.line, backgroundColor: '#eee' },
  input: { borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, color: colours.text, backgroundColor: 'white' },
});
