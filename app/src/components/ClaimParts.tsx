import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { foreignLabel, guessMode, SECTIONS, setClaimMeta, TRAVEL_MODES } from '@/domain/claimSections';
import { format, money } from '@/domain/money';
import { dayKey, dayTitle } from '@/domain/month';
import { AppState } from '@/domain/types';
import { Claim, ClaimLine, markPaid } from '@/domain/work';
import { approvalText } from '@/domain/approval';
import { changeLine } from '@/domain/approvalRecord';
import { approvalStatus } from '@/services/approvals';
import { Card, Muted } from '@/components/ui';
import { colours } from '@/components/theme';
import { WORK_BLUE } from '@/components/SideSwitch';
import { update } from '@/state/store';

const gbp = (p: number) => format(money(p));

function detail(l: ClaimLine): string | null {
  const e = l.expense;
  if (l.section === 'mileage') return `🚗 ${e.mileage?.miles ?? ''} miles${e.travel?.returnTrip ? ' (there and back)' : ''}`;
  if (l.section === 'travel') {
    const mode = TRAVEL_MODES.find((m) => m.key === (e.travel?.mode ?? guessMode(e)))?.label ?? '';
    const route = e.travel?.from || e.travel?.to ? ` · ${e.travel?.from ?? '?'} → ${e.travel?.to ?? '?'}` : '';
    return `${mode}${route}`;
  }
  if (l.section === 'entertainment' && e.guests) return `With ${e.guests.name || 'guests'}${e.guests.organisation ? ` (${e.guests.organisation})` : ''} · ${e.guests.count} people`;
  return null;
}

/** The purchases on a claim, in the claim form's parts (Travel, Mileage, Entertainment, Hotels, meals and other). */
export function ClaimLines({ c }: { c: Claim }) {
  const groups = SECTIONS.map((s) => ({ ...s, lines: c.lines.filter((l) => l.section === s.key) })).filter((g) => g.lines.length);
  return (
    <>
      {groups.map((g) => (
        <View key={g.key} style={{ gap: 6 }}>
          <View style={st.head}>
            <Text style={st.headText}>{g.icon} {g.label.toUpperCase()}</Text>
            <Text style={st.headText}>{gbp(g.lines.reduce((t, l) => t + l.workPence, 0))}</Text>
          </View>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {g.lines.map((l, i) => {
              const d = detail(l);
              return (
                <Pressable key={l.expense.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/expense/[id]', params: { id: l.expense.id } })} style={[st.row, i > 0 && st.line]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={st.name}>{merchantName(l.expense)}</Text>
                    <Muted>{dayTitle(new Date(`${dayKey(new Date(l.expense.occurredAt))}T12:00:00Z`))}{(l.expense.photoCount ?? 0) > 0 ? ' · 🧾 receipt' : ''}{l.expense.foreign ? ` · ${foreignLabel(l.expense.foreign)}` : ''}</Muted>
                    {d ? <Muted>{d}</Muted> : null}
                    {l.personalCount ? <Muted>{l.personalCount} {l.personalCount === 1 ? 'item' : 'items'} yours ({gbp(l.personalPence)}), not claimed</Muted> : null}
                  </View>
                  <Text style={st.name}>{gbp(l.workPence)} ›</Text>
                </Pressable>
              );
            })}
          </Card>
        </View>
      ))}
    </>
  );
}

/** Advance or per diem, budget codes, abroad, purpose. All optional; folded away until you open it. */
export function ClaimDetails({ c, state }: { c: Claim; state: AppState }) {
  const m = c.meta;
  const filled = [m.advancePence ? `advance ${gbp(m.advancePence)}` : '', m.costCentre ? `cost centre ${m.costCentre}` : '', m.project ? `project ${m.project}` : '', m.abroad ? 'outside UK/EU' : ''].filter(Boolean);
  const [open, setOpen] = useState(false);
  const save = (meta: Parameters<typeof setClaimMeta>[2]) => update((s) => setClaimMeta(s, c.key, meta));
  return (
    <Card style={{ gap: 10 }}>
      <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.name}>Claim details</Text>
          <Muted>{filled.length ? filled.join(' · ') : 'Advance, budget codes, travel abroad. Only if they apply.'}</Muted>
        </View>
        <Text style={st.name}>{open ? '⌃' : '⌄'}</Text>
      </Pressable>
      {open ? (
        <>
          <Box label="Given money up front? (advance or per diem, £)" value={m.advancePence ? (m.advancePence / 100).toFixed(2) : ''} placeholder="e.g. 300"
            keyboard="decimal-pad" onSave={(v) => { const p = Math.round(parseFloat(v.replace(/[£,]/g, '')) * 100); save({ advancePence: p > 0 ? p : undefined }); }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Box label="Cost centre" value={m.costCentre ?? ''} placeholder={state.lastCodes?.costCentre ?? 'Optional'} onSave={(v) => save({ costCentre: v })} />
            <Box label="Project / activity no." value={m.project ?? ''} placeholder={state.lastCodes?.project ?? 'Optional'} onSave={(v) => save({ project: v })} />
          </View>
          {!m.costCentre && !m.project && (state.lastCodes?.costCentre || state.lastCodes?.project) ? (
            <Text style={st.link} onPress={() => save({ costCentre: state.lastCodes?.costCentre ?? '', project: state.lastCodes?.project ?? '' })}>Use last time’s codes</Text>
          ) : null}
          <Box label="What it was for (purpose)" value={m.purpose ?? ''} placeholder={c.name} onSave={(v) => save({ purpose: v || undefined })} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[st.body, { flex: 1 }]}>The trip was outside the UK/EU</Text>
            <Switch value={!!m.abroad} onValueChange={(v) => save({ abroad: v })} accessibilityLabel="The trip was outside the UK/EU" />
          </View>
        </>
      ) : null}
    </Card>
  );
}

/** Spent and advance as two bold numbers, then who owes whom: green owed to you, red you owe back. Tap the advance to change it. */
export function ClaimMoney({ c }: { c: Claim }) {
  const advance = c.meta.advancePence ?? 0;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const even = advance > 0 && !c.owedPence && !c.handBackPence;
  const [label, amount, tone] = c.handBackPence ? ['You owe back', c.handBackPence, 'owe'] as const
    : even ? ['Nothing owed either way', 0, 'even'] as const : ['Owed to you', c.owedPence, 'owed'] as const;
  const open = () => { setText(advance ? (advance / 100).toFixed(2) : ''); setEditing(true); };
  const save = () => {
    const p = Math.round(parseFloat(text.replace(/[£,\s]/g, '')) * 100);
    update((s) => setClaimMeta(s, c.key, { advancePence: p > 0 ? p : undefined }));
    setEditing(false);
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={st.stat}><Text style={st.statLabel}>SPENT</Text><Text style={st.statNum}>{gbp(c.totalPence)}</Text></View>
        {editing ? (
          <View style={[st.stat, st.adv, { gap: 4 }]}>
            <Text style={st.statLabel}>ADVANCE (£)</Text>
            <TextInput autoFocus value={text} onChangeText={setText} onSubmitEditing={save} placeholder="e.g. 300" placeholderTextColor={colours.muted}
              keyboardType="decimal-pad" accessibilityLabel="Advance in pounds" style={[st.input, { paddingVertical: 6 }]} />
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Text style={st.link} onPress={save}>Save</Text>
              <Text style={[st.link, { color: colours.muted }]} onPress={() => setEditing(false)}>Cancel</Text>
            </View>
          </View>
        ) : advance ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Advance ${gbp(advance)}, tap to change`} onPress={open} style={[st.stat, st.adv]}>
            <Text style={st.statLabel}>ADVANCE ✎</Text><Text style={[st.statNum, { color: WORK_BLUE }]}>{gbp(advance)}</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={open} style={[st.stat, st.addAdv]}>
            <Text style={[st.link, { color: WORK_BLUE }]}>+ Add an advance</Text>
            <Muted>Money given up front</Muted>
          </Pressable>
        )}
      </View>
      <View style={[st.res, tone === 'owe' ? st.resOwe : tone === 'even' ? st.resEven : st.resOwed]}>
        <Text style={[st.resLabel, { color: tone === 'owe' ? colours.danger : tone === 'even' ? colours.text : colours.accent }]}>{label}</Text>
        {tone !== 'even' ? <Text style={[st.resNum, { color: tone === 'owe' ? colours.danger : colours.accent }]}>{gbp(amount)}</Text> : null}
      </View>
      {advance ? <Text style={st.sum}>{gbp(c.totalPence)} spent − {gbp(advance)} advance</Text> : null}
    </View>
  );
}

function Box({ label, value, placeholder, onSave, keyboard }: { label: string; value: string; placeholder?: string; onSave: (v: string) => void; keyboard?: 'decimal-pad' }) {
  const [v, setV] = useState(value);
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={st.small}>{label}</Text>
      <TextInput value={v} placeholder={placeholder} placeholderTextColor={colours.muted} keyboardType={keyboard} accessibilityLabel={label}
        onChangeText={setV} onBlur={() => { if (v !== value) onSave(v.trim()); }} onSubmitEditing={() => { if (v !== value) onSave(v.trim()); }} style={st.input} />
    </View>
  );
}

const st = StyleSheet.create({
  stat: { flex: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colours.bg },
  adv: { backgroundColor: '#EAF2FB' },
  statLabel: { fontSize: 11, fontWeight: '700', color: colours.muted, letterSpacing: 0.5 },
  statNum: { fontSize: 24, fontWeight: '800', color: colours.text, marginTop: 2 },
  res: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  resOwed: { backgroundColor: colours.accentSoft },
  resOwe: { backgroundColor: colours.dangerSoft },
  resEven: { backgroundColor: colours.bg },
  resLabel: { fontSize: 16, fontWeight: '700' },
  resNum: { fontSize: 26, fontWeight: '800' },
  addAdv: { backgroundColor: 'white', borderWidth: 1, borderStyle: 'dashed', borderColor: WORK_BLUE, justifyContent: 'center', gap: 2 },
  question: { backgroundColor: '#EEF4FC', borderRadius: 10, padding: 10, gap: 2 },
  questionTitle: { fontSize: 14, fontWeight: '700', color: '#1B4F8F' },
  changed: { backgroundColor: colours.dangerSoft, borderRadius: 10, padding: 10, gap: 2 },
  changedTitle: { fontSize: 14, fontWeight: '700', color: colours.danger },
  sum: { fontSize: 13, color: colours.muted, textAlign: 'right', marginTop: -4 },
  head: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6 },
  headText: { fontSize: 13, fontWeight: '700', color: colours.muted, letterSpacing: 0.3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  body: { fontSize: 15, color: colours.text },
  small: { fontSize: 12, color: colours.muted, fontWeight: '600' },
  link: { fontSize: 14, color: colours.accent, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, color: colours.text, backgroundColor: 'white' },
});

/** Approve by link: where the claim is up to with the approver. Checks for an answer when the claim opens. */
export function ApprovalCard({ c }: { c: Claim }) {
  const a = c.meta.approval;
  const [checking, setChecking] = useState(false);
  const apply = useCallback((r: Awaited<ReturnType<typeof approvalStatus>>) => {
    if (!a || r.status === 'withdrawn') return;
    const q = r.financeQuestion ?? undefined, fin = r.financeApprovedAt ?? undefined;
    if (r.status !== a.status || (r.note ?? undefined) !== a.note || (r.approverName ?? undefined) !== a.approverName || q !== a.financeQuestion || fin !== a.financeApprovedAt) {
      update((s) => setClaimMeta(s, c.key, { approval: { ...a, status: r.status as typeof a.status, note: r.note ?? undefined, decidedAt: r.decidedAt ?? undefined, approverName: r.approverName ?? undefined, financeQuestion: q, financeApprovedAt: fin } }));
    }
    // Finance marked it paid: the claim moves to Paid back.
    if (r.paidAt && !c.paidAt) update((s) => markPaid(s, c.key, true, new Date(r.paidAt!)));
  }, [a, c.key, c.paidAt]);
  const check = () => {
    if (!a) return;
    setChecking(true);
    approvalStatus(a.id, a.ownerToken).then(apply, () => undefined).finally(() => setChecking(false));
  };
  // Look for an answer (and, for a finance team, a question or payment) when the claim opens. Offline: keep what we know.
  useEffect(() => { if (a && (a.status === 'waiting' || (a.status === 'approved' && !c.paidAt))) approvalStatus(a.id, a.ownerToken).then(apply, () => undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return null;
  const changed = changeLine(c);
  const tone = a.status === 'approved' ? colours.accent : a.status === 'sentBack' ? colours.danger : colours.amber;
  return (
    <Card style={{ gap: 6, borderColor: tone }}>
      <Text style={[st.name, { color: tone }]}>{approvalText(a)}</Text>
      {a.financeApprovedAt && a.status === 'approved' ? <Text style={[st.name, { color: colours.accent }]}>✓ Approved for payment by finance</Text> : null}
      <Muted>Sent {new Date(a.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{a.decidedAt ? ` · answered ${new Date(a.decidedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}</Muted>
      {a.financeQuestion ? (
        <View style={st.question}>
          <Text style={st.questionTitle}>Finance asked</Text>
          <Text style={st.body}>“{a.financeQuestion}”</Text>
          <Muted>Reply to them by email or in person; the app doesn’t send replies yet.</Muted>
        </View>
      ) : null}
      {changed && a.status !== 'sentBack' ? (
        <View style={st.changed}>
          <Text style={st.changedTitle}>{changed}</Text>
          <Muted>{a.status === 'approved' ? 'Your exports say so, so finance will see it. Send it again so they can approve the change.' : 'They’ll see the claim as it was. Send a new link so they see the change.'}</Muted>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 18 }}>
        {a.status === 'waiting' ? <Text style={st.link} onPress={check}>{checking ? 'Checking…' : 'Check for an answer'}</Text> : null}
        <Text style={st.link} onPress={() => router.push({ pathname: '/send-approval', params: { key: c.key } })}>{a.status === 'sentBack' ? 'Fix it and send again' : changed ? 'Send it to approve again' : 'Send the link again'}</Text>
      </View>
    </Card>
  );
}
