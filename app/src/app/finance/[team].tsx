import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { sectionLabel } from '@/domain/approval';
import { FinanceClaim, financeTotals, Filter, flagsOf, matches, needsLook, recordLines, Stage, STAGE_LABEL, stageOf, Usage, usageText, when } from '@/domain/finance';
import { format, money } from '@/domain/money';
import { colours } from '@/components/theme';
import { financeApprove, financeAsk, financeList, financePaid, financePhotos, financeSendBack } from '@/services/approvals';
import { downloadFinanceExcel, financeExcel } from '@/services/financeFiles';
import { update } from '@/state/store';

const gbp = (p: number) => format(money(p));
const niceDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const STAGE_STYLE: Record<Stage, { bg: string; fg: string }> = {
  toCheck: { bg: '#E8F0FB', fg: '#1B4F8F' }, toPay: { bg: '#E3F1EC', fg: '#15513F' }, waiting: { bg: '#FCEBDD', fg: '#8A4A12' }, sentBack: { bg: '#FBE4E2', fg: '#8C1D17' },
  paid: { bg: '#EDECE8', fg: '#45454C' }, replaced: { bg: '#EDECE8', fg: '#45454C' },
};
const FLAG_STYLE = { danger: { bg: '#FDF2F1', fg: '#7A1A14' }, warn: { bg: '#FFF6F0', fg: '#5B2E0B' }, info: { bg: '#F3F6FB', fg: '#1B3D6B' } };
const FILTERS: [Filter, string][] = [['all', 'All'], ['toCheck', 'To check'], ['toPay', 'Approved for payment'], ['waiting', 'Waiting for manager'], ['sentBack', 'Sent back'], ['paid', 'Paid'], ['look', 'Need a look']];

/** The finance team's view: every claim their staff sent for approval. Opened from the private finance link. */
export default function FinanceScreen() {
  const { team, t } = useLocalSearchParams<{ team: string; t?: string }>();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const [data, setData] = useState<{ name: string; code: string; claims: FinanceClaim[]; usage?: Usage } | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const load = useCallback(() => {
    if (!team || !t) { setFailed(true); return; }
    financeList(team, t).then((r) => {
      setData({ ...r.team, claims: r.claims, usage: r.usage }); setFailed(false);
      // Keep the link on this device, so it can be found again from Your details.
      update((s) => ((s.financeLinks ?? []).some((l) => l.team === team) ? s : { ...s, financeLinks: [...(s.financeLinks ?? []), { team, t, name: r.team.name, code: r.team.code }] }));
    }, () => setFailed(true));
  }, [team, t]);
  // New claims show up by themselves: look again every 20 seconds.
  useEffect(() => { const first = setTimeout(load, 0); const i = setInterval(load, 20000); return () => { clearTimeout(first); clearInterval(i); }; }, [load]);

  if (failed && !data) return <View style={st.page}><Stack.Screen options={{ title: 'Finance view' }} /><View style={st.box}><Text style={st.h1}>This finance link doesn’t work</Text><Text style={st.muted}>Check you copied the whole link.</Text></View></View>;
  if (!data) return <View style={st.page}><Stack.Screen options={{ title: 'Finance view' }} /><Text style={[st.muted, { padding: 24 }]}>Opening…</Text></View>;

  const list = data.claims;
  const tot = financeTotals(list, new Date());
  const rows = list.filter((f) => matches(f, filter));
  const picked = list.find((f) => f.id === sel) ?? (wide ? rows[0] : undefined);
  const count = (f: Filter) => list.filter((x) => matches(x, f)).length;
  const patch = (id: string, p: Partial<FinanceClaim>) => {
    const counted = p.financeApprovedAt && !list.find((x) => x.id === id)?.financeApprovedAt;
    setData({ ...data, claims: list.map((x) => (x.id === id ? { ...x, ...p } : x)), usage: data.usage && counted ? { ...data.usage, used: data.usage.used + 1 } : data.usage });
  };
  const use = data.usage ? usageText(data.usage) : null;

  const listView = (
    <View style={{ flex: wide ? 1.6 : undefined, gap: 12, minWidth: 0 }}>
      <View style={st.tiles}>
        <Tile label="To check" value={gbp(tot.toCheck.pence)} sub={plural(tot.toCheck.count)} colour="#1B4F8F" />
        <Tile label="Approved for payment" value={gbp(tot.toPay.pence)} sub={plural(tot.toPay.count)} colour={colours.accent} />
        <Tile label="Waiting for a manager" value={gbp(tot.waiting.pence)} sub={plural(tot.waiting.count)} />
        <Tile label="Paid this month" value={gbp(tot.paid.pence)} sub={plural(tot.paid.count)} />
        <Tile label="VAT on receipts" value={gbp(tot.vatPence)} sub="Approved and paid claims" />
        <Tile label="Need a look" value={plural(tot.look)} sub="Duplicates, changes" colour="#8A4A12" soft />
      </View>
      <View style={st.chips}>
        {FILTERS.map(([k, label]) => (
          <Pressable key={k} accessibilityRole="button" onPress={() => setFilter(k)} style={[st.chip, filter === k && st.chipOn]}>
            <Text style={[st.chipText, filter === k && { color: 'white' }]}>{label} ({count(k)})</Text>
          </Pressable>
        ))}
      </View>
      <View style={st.box}>
        {rows.length ? rows.map((f, i) => {
          const stage = stageOf(f), flag = needsLook(f) ? flagsOf(f).find((x) => x.tone !== 'info') : null;
          return (
            <Pressable key={f.id} accessibilityRole="button" onPress={() => setSel(f.id)} style={[st.row, i > 0 && st.rowLine, picked?.id === f.id && wide && { backgroundColor: '#F3F9F7' }]}>
              <View style={{ flex: 1.2, gap: 2 }}>
                <Text style={st.strong}>{f.claim.claimant || 'Someone'}</Text>
                <Text style={st.small}>{f.claim.purpose}</Text>
                <Text style={st.small}>Sent {niceDay(f.createdAt.slice(0, 10))} · {f.claim.lines.length} {f.claim.lines.length === 1 ? 'purchase' : 'purchases'}</Text>
              </View>
              <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
                <Text style={[st.pill, { backgroundColor: STAGE_STYLE[stage].bg, color: STAGE_STYLE[stage].fg }]}>{STAGE_LABEL[stage]}</Text>
                {flag ? <Text style={st.flagShort}>{flag.title}</Text> : null}
                {f.approverName && f.status !== 'waiting' ? <Text style={st.small}>by {f.approverName}</Text> : null}
              </View>
              <Text style={st.amount}>{gbp(f.claim.totalPence)}</Text>
            </Pressable>
          );
        }) : <Text style={[st.muted, { padding: 20, textAlign: 'center' }]}>{list.length ? 'No claims here.' : `No claims yet. Give staff the team code ${data.code}: claims they send for approval appear here by themselves.`}</Text>}
      </View>
    </View>
  );

  const detail = picked ? (
    <Detail key={picked.id} f={picked} team={team!} t={t!} wide={wide} onBack={() => setSel(null)}
      onChange={(p) => patch(picked.id, p)} onToast={setToast} />
  ) : null;

  return (
    <View style={st.page}>
      <Stack.Screen options={{ title: `${data.name} · Finance` }} />
      <ScrollView contentContainerStyle={st.content}>
        <View style={st.head}>
          <View style={{ flex: 1, minWidth: 220, gap: 2 }}>
            <Text style={st.h1}>{data.name}</Text>
            <Text style={st.muted}>Team code <Text style={st.strong}>{data.code}</Text> · staff enter it in Your details for claims · updates by itself</Text>
          </View>
          {use ? (
            <View style={[st.usage, use.tone !== 'ok' && { borderColor: '#D9A066', backgroundColor: '#FFF8F1' }]}>
              <Text style={st.strong}>{use.text}</Text>
              <Text style={st.small}>{use.sub}</Text>
            </View>
          ) : null}
          {financeExcel ? (
            <Pressable accessibilityRole="button" style={st.btn} onPress={() => downloadFinanceExcel(list, data.name)}><Text style={st.btnText}>Download approved claims (Excel)</Text></Pressable>
          ) : null}
        </View>
        {toast ? <Pressable onPress={() => setToast('')} style={st.toast}><Text style={{ color: 'white', fontSize: 14 }}>{toast}</Text></Pressable> : null}
        {wide ? <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>{listView}{detail}</View> : detail ?? listView}
      </ScrollView>
    </View>
  );
}

const plural = (n: number) => `${n} ${n === 1 ? 'claim' : 'claims'}`;

function Tile({ label, value, sub, colour, soft }: { label: string; value: string; sub: string; colour?: string; soft?: boolean }) {
  return (
    <View style={[st.tile, soft && { backgroundColor: '#FFF6F0', borderColor: '#F1D3BE' }]}>
      <Text style={[st.small, colour && soft ? { color: colour, fontWeight: '600' } : null]}>{label}</Text>
      <Text style={[st.tileNum, colour ? { color: colour } : null]}>{value}</Text>
      <Text style={[st.small, colour && soft ? { color: colour } : null]}>{sub}</Text>
    </View>
  );
}

function Detail({ f, team, t, wide, onBack, onChange, onToast }: {
  f: FinanceClaim; team: string; t: string; wide: boolean; onBack: () => void; onChange: (p: Partial<FinanceClaim>) => void; onToast: (s: string) => void;
}) {
  const c = f.claim, stage = stageOf(f);
  const [photos, setPhotos] = useState<string[]>([]);
  const [big, setBig] = useState<string | null>(null);
  const [asking, setAsking] = useState<false | 'ask' | 'back'>(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (f.photoCount) financePhotos(team, t, f.id).then((r) => setPhotos(r.photos), () => undefined); }, [team, t, f.id, f.photoCount]);
  const photosFor = (i: number) => (c.photoLines ?? []).map((line, n) => (line === i ? photos[n] : null)).filter((x): x is string => !!x);
  const first = (c.claimant || 'them').split(' ').filter((w) => !/^(mr|mrs|ms|miss|dr|prof)\.?$/i.test(w))[0] || 'them';
  const owed = Math.max(0, c.totalPence - c.advancePence);
  const tone = stage === 'toPay' || stage === 'paid' ? colours.accent : stage === 'toCheck' ? '#1B4F8F' : stage === 'sentBack' ? colours.danger : '#C98A00';

  async function pay() {
    setBusy(true);
    try { const r = await financePaid(team, t, f.id); onChange({ paidAt: r.paidAt, financeApprovedAt: f.financeApprovedAt ?? r.paidAt, events: [...f.events, { at: r.paidAt, text: 'Marked paid by finance' }] }); onToast(`${c.claimant || 'They'} will see it’s paid.`); }
    catch { onToast('It couldn’t be saved just now. Try again.'); } finally { setBusy(false); }
  }
  async function ask() {
    setBusy(true);
    try {
      if (asking === 'back') { const r = await financeSendBack(team, t, f.id, q.trim()); onChange({ status: 'sentBack', note: `Finance: ${q.trim()}`, events: r.events }); onToast(`Sent back to ${first} with your note.`); }
      else { const r = await financeAsk(team, t, f.id, q.trim()); onChange({ events: r.events }); onToast(`Question sent to ${first}. It shows on their claim.`); }
      setAsking(false); setQ('');
    } catch { onToast('It couldn’t be sent just now. Try again.'); } finally { setBusy(false); }
  }
  async function approve() {
    setBusy(true);
    try { const r = await financeApprove(team, t, f.id); onChange({ financeApprovedAt: r.financeApprovedAt, events: r.events }); onToast(`Approved for payment. ${first} will see it.`); }
    catch { onToast('It couldn’t be saved just now. Try again.'); } finally { setBusy(false); }
  }

  return (
    <View style={[st.box, { flex: wide ? 1 : undefined, padding: 18, gap: 14, minWidth: 0 }]}>
      {!wide ? <Text style={st.link} onPress={onBack}>‹ All claims</Text> : null}
      <View style={{ gap: 2 }}>
        <Text style={st.small}>{c.claimant || 'Someone'}{c.staffId ? ` · ${c.staffId}` : ''}</Text>
        <Text style={st.h2}>{c.purpose}</Text>
        <Text style={st.small}>{[c.payer ? `Claim to ${c.payer}` : '', c.costCentre ? `Cost centre ${c.costCentre}` : '', c.project ? `Project ${c.project}` : ''].filter(Boolean).join(' · ')}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Stat label="Spent" value={gbp(c.totalPence)} bg="#F6F5F2" fg={colours.text} />
        <Stat label="Advance" value={gbp(c.advancePence)} bg="#EEF4FC" fg="#1B4F8F" />
        <Stat label={c.handBackPence ? 'To hand back' : 'To pay them'} value={gbp(c.handBackPence || owed)} bg={c.handBackPence ? '#FBE4E2' : '#E8F3EF'} fg={c.handBackPence ? '#8C1D17' : '#15513F'} />
      </View>
      <View style={[st.record, { borderColor: tone }]}>
        <Text style={[st.recordHead, { color: tone }]}>{stage === 'waiting' ? 'WAITING FOR MANAGER' : stage === 'sentBack' ? 'SENT BACK' : stage === 'replaced' ? 'REPLACED BY A NEWER VERSION' : 'APPROVAL RECORD'}</Text>
        {recordLines(f).map((l, i) => <Text key={i} style={i === 0 ? st.strong : st.body}>{l}</Text>)}
      </View>
      {flagsOf(f).map((x, i) => (
        <View key={i} style={[st.flag, { backgroundColor: FLAG_STYLE[x.tone].bg }]}>
          <Text style={{ fontWeight: '700', color: FLAG_STYLE[x.tone].fg }}>{x.title}</Text>
          <Text style={{ color: FLAG_STYLE[x.tone].fg, fontSize: 13 }}>{x.text}</Text>
        </View>
      ))}
      <View style={{ gap: 6 }}>
        <Text style={st.h3}>Purchases</Text>
        {c.lines.map((l, i) => (
          <View key={i} style={[st.line, i > 0 && st.rowLine]}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.strong}>{l.shop}</Text>
                <Text style={st.small}>{niceDay(l.day)} · {sectionLabel(l.section).label}{l.detail ? ` · ${l.detail}` : ''}{l.foreign ? ` · ${l.foreign}` : ''}</Text>
                {l.items.length ? <Text style={st.small}>{l.items.join(', ')}</Text> : null}
                {l.personalNote ? <Text style={st.small}>{l.personalNote}</Text> : null}
                {l.warning ? <Text style={[st.small, { color: colours.danger, fontWeight: '600' }]}>⚠️ {l.warning}</Text> : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={st.strong}>{gbp(l.claimedPence)}</Text>
                <Text style={st.small}>{l.vatPence ? `VAT ${gbp(l.vatPence)}` : 'No VAT'}</Text>
              </View>
            </View>
            {photosFor(i).length ? (
              <View style={{ flexDirection: 'row', gap: 8, paddingTop: 6 }}>
                {photosFor(i).map((u) => (
                  <Pressable key={u} accessibilityRole="imagebutton" accessibilityLabel={`Receipt from ${l.shop}`} onPress={() => setBig(u)}>
                    <Image source={{ uri: u }} style={st.thumb} />
                  </Pressable>
                ))}
              </View>
            ) : !l.hasPhoto && l.section !== 'mileage' ? <Text style={[st.small, { color: colours.warn, fontWeight: '600' }]}>No receipt photo</Text> : null}
          </View>
        ))}
      </View>
      <View style={{ gap: 6 }}>
        <Text style={st.h3}>History</Text>
        {f.events.map((e, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
            <View style={st.dot} />
            <Text style={[st.body, { flex: 1 }]}><Text style={st.muted}>{when(e.at)}</Text> · {e.text}</Text>
          </View>
        ))}
      </View>
      {asking ? (
        <View style={{ gap: 8 }}>
          <TextInput value={q} onChangeText={setQ} multiline placeholder={asking === 'back' ? `Why it’s going back to ${first} (they’ll see this)` : `Your question for ${first}`} placeholderTextColor={colours.muted} style={st.input} accessibilityLabel={asking === 'back' ? 'Reason for sending back' : 'Question'} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" disabled={busy || !q.trim()} style={[st.btn, st.btnMain, (busy || !q.trim()) && { opacity: 0.5 }]} onPress={ask}><Text style={[st.btnText, { color: 'white' }]}>{asking === 'back' ? 'Send back' : 'Send question'}</Text></Pressable>
            <Pressable accessibilityRole="button" style={st.btn} onPress={() => setAsking(false)}><Text style={st.btnText}>Cancel</Text></Pressable>
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {stage === 'toCheck' && !asking ? (
          <>
            <Pressable accessibilityRole="button" disabled={busy} style={[st.btn, st.btnMain]} onPress={approve}><Text style={[st.btnText, { color: 'white' }]}>{busy ? 'Saving…' : 'Approve for payment'}</Text></Pressable>
            <Pressable accessibilityRole="button" style={st.btn} onPress={() => setAsking('back')}><Text style={st.btnText}>Send back</Text></Pressable>
          </>
        ) : null}
        {stage === 'toPay' ? (
          <Pressable accessibilityRole="button" disabled={busy} style={[st.btn, st.btnMain]} onPress={pay}><Text style={[st.btnText, { color: 'white' }]}>{busy ? 'Saving…' : 'Mark paid'}</Text></Pressable>
        ) : null}
        {!asking && stage !== 'replaced' ? <Pressable accessibilityRole="button" style={st.btn} onPress={() => setAsking('ask')}><Text style={st.btnText}>Ask {first} a question</Text></Pressable> : null}
      </View>
      <Modal visible={!!big} transparent animationType="fade" onRequestClose={() => setBig(null)}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => setBig(null)} style={st.overlay}>
          {big ? <Image source={{ uri: big }} style={st.bigPhoto} resizeMode="contain" /> : null}
          <Text style={st.close}>✕  Close</Text>
        </Pressable>
      </Modal>
    </View>
  );
}

function Stat({ label, value, bg, fg }: { label: string; value: string; bg: string; fg: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 10, padding: 10, gap: 2 }}>
      <Text style={{ fontSize: 12, color: fg }}>{label}</Text>
      <Text style={{ fontSize: 18, fontWeight: '700', color: fg }}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: colours.bg },
  content: { padding: 20, gap: 16, maxWidth: 1320, width: '100%', alignSelf: 'center', paddingBottom: 60 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  h1: { fontSize: 24, fontWeight: '700', color: colours.text },
  h2: { fontSize: 20, fontWeight: '700', color: colours.text },
  h3: { fontSize: 15, fontWeight: '700', color: colours.text },
  muted: { fontSize: 13, color: colours.muted },
  small: { fontSize: 12.5, color: colours.muted },
  body: { fontSize: 13.5, color: colours.text },
  strong: { fontSize: 14, fontWeight: '600', color: colours.text },
  amount: { fontSize: 15, fontWeight: '700', color: colours.text, minWidth: 80, textAlign: 'right' },
  link: { fontSize: 14, fontWeight: '600', color: colours.accent },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: 112, backgroundColor: 'white', borderRadius: 14, borderWidth: 1, borderColor: colours.line, padding: 14, gap: 4 },
  tileNum: { fontSize: 22, fontWeight: '700', color: colours.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: '#D9D6CF', backgroundColor: 'white', paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  chipOn: { backgroundColor: colours.text, borderColor: colours.text },
  chipText: { fontSize: 13, fontWeight: '500', color: colours.text },
  box: { backgroundColor: 'white', borderRadius: 14, borderWidth: 1, borderColor: colours.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14 },
  rowLine: { borderTopWidth: 1, borderTopColor: '#EFEDE8' },
  pill: { fontSize: 12, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  flagShort: { fontSize: 12, fontWeight: '600', color: '#9A3412' },
  record: { borderWidth: 1.5, borderRadius: 12, padding: 14, gap: 4 },
  recordHead: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  flag: { borderRadius: 10, padding: 10, gap: 2 },
  line: { paddingVertical: 10 },
  thumb: { width: 64, height: 80, borderRadius: 6, backgroundColor: '#EEE' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colours.accent, marginTop: 6 },
  input: { borderWidth: 1, borderColor: colours.line, borderRadius: 10, padding: 10, fontSize: 14, minHeight: 70, color: colours.text, backgroundColor: 'white' },
  btn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: '#D9D6CF', backgroundColor: 'white', justifyContent: 'center' },
  btnMain: { backgroundColor: colours.accent, borderColor: colours.accent },
  btnText: { fontSize: 14, fontWeight: '600', color: colours.text },
  usage: { borderWidth: 1, borderColor: colours.line, backgroundColor: 'white', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, gap: 2 },
  toast: { backgroundColor: colours.text, borderRadius: 10, padding: 12 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', padding: 16, gap: 12 },
  bigPhoto: { width: '100%', height: '85%' },
  close: { color: 'white', fontSize: 16, fontWeight: '600' },
});
