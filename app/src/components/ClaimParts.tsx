import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { merchantName } from '@/domain/breakdown';
import { foreignLabel, guessMode, SECTIONS, setClaimMeta, TRAVEL_MODES } from '@/domain/claimSections';
import { format, money } from '@/domain/money';
import { dayKey, dayTitle } from '@/domain/month';
import { AppState } from '@/domain/types';
import { Claim, ClaimLine } from '@/domain/work';
import { approvalText } from '@/domain/approval';
import { approvalStatus } from '@/services/approvals';
import { Card, Muted } from '@/components/ui';
import { colours } from '@/components/theme';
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

/** Total, and with an advance: what's owed to you or what to hand back. */
export function ClaimMoney({ c }: { c: Claim }) {
  if (!c.meta.advancePence) return null;
  return (
    <View style={{ gap: 2, paddingTop: 4 }}>
      <Muted>Spent {gbp(c.totalPence)} · advance {gbp(c.meta.advancePence)}</Muted>
      {c.handBackPence ? <Text style={[st.name, { color: colours.danger }]}>{gbp(c.handBackPence)} to hand back</Text>
        : <Text style={[st.name, { color: colours.accent }]}>{gbp(c.owedPence)} owed to you</Text>}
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
    if (!a) return;
    if (r.status !== a.status || (r.note ?? undefined) !== a.note) {
      update((s) => setClaimMeta(s, c.key, { approval: { ...a, status: r.status, note: r.note ?? undefined, decidedAt: r.decidedAt ?? undefined } }));
    }
  }, [a, c.key]);
  const check = () => {
    if (!a) return;
    setChecking(true);
    approvalStatus(a.id, a.ownerToken).then(apply, () => undefined).finally(() => setChecking(false));
  };
  // Look for an answer when the claim opens (offline or expired: keep what we know).
  useEffect(() => { if (a?.status === 'waiting') approvalStatus(a.id, a.ownerToken).then(apply, () => undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return null;
  const tone = a.status === 'approved' ? colours.accent : a.status === 'sentBack' ? colours.danger : colours.amber;
  return (
    <Card style={{ gap: 6, borderColor: tone }}>
      <Text style={[st.name, { color: tone }]}>{approvalText(a)}</Text>
      <Muted>Sent {new Date(a.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{a.decidedAt ? ` · answered ${new Date(a.decidedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}</Muted>
      <View style={{ flexDirection: 'row', gap: 18 }}>
        {a.status === 'waiting' ? <Text style={st.link} onPress={check}>{checking ? 'Checking…' : 'Check for an answer'}</Text> : null}
        <Text style={st.link} onPress={() => router.push({ pathname: '/send-approval', params: { key: c.key } })}>{a.status === 'sentBack' ? 'Fix it and send again' : 'Send the link again'}</Text>
      </View>
    </Card>
  );
}
