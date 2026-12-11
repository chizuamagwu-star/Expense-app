import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FORM_SOURCES, formValue, guessSource } from '@/domain/claimExport';
import { ClaimForm, FormSource, newId } from '@/domain/types';
import { claimsList } from '@/domain/work';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { fillForm, FormBox, formBoxes, pickPdf, saveFormPdf } from '@/services/claimFiles';
import { update, useAppState } from '@/state/store';

type Draft = { id: string; name: string; dataUrl: string | null; boxes: FormBox[]; fields: Record<string, FormSource> };

/** Your school's or company's own claim form: upload the fillable PDF once, say what goes in each box, then fill it in for any claim. */
export default function ClaimFormScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const state = useAppState();
  const c = claimsList(state, new Date()).find((x) => x.key === key);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const claimant = state.profile.name ?? '';

  async function upload() {
    setMsg('');
    const file = await pickPdf();
    if (!file) return;
    try {
      const boxes = await formBoxes(file.dataUrl);
      if (!boxes.some((b) => b.kind === 'text')) {
        setMsg('This PDF has no boxes to type into. It may be a scanned paper form, which can’t be filled in yet. Ask your school or company for the fillable version.');
        return;
      }
      const fields = Object.fromEntries(boxes.filter((b) => b.kind === 'text').map((b) => [b.name, guessSource(b.name)]));
      setDraft({ id: newId(), name: file.fileName.replace(/\.pdf$/i, ''), dataUrl: file.dataUrl, boxes, fields });
    } catch {
      setMsg('That file couldn’t be opened as a PDF form.');
    }
  }

  async function saveDraft() {
    if (!draft) return;
    if (draft.dataUrl) await saveFormPdf(draft.id, draft.dataUrl);
    const form: ClaimForm = { id: draft.id, name: draft.name.trim() || 'Claim form', fields: draft.fields };
    update((s) => ({ ...s, claimForms: [...s.claimForms.filter((f) => f.id !== form.id), form] }));
    setDraft(null);
    setMsg(`Saved “${form.name}”. Tap it below to fill it in.`);
  }

  async function fill(form: ClaimForm) {
    if (!c) return;
    setBusy(true); setMsg('');
    try {
      setMsg((await fillForm(form, c, claimant)) ? 'Filled in and downloaded. Check it, sign it if it asks, then send it with your receipts.' : 'The form file is missing from this device. Remove it and upload it again.');
    } catch { setMsg('Sorry, that didn’t work.'); } finally { setBusy(false); }
  }

  if (!c) return <Screen><Muted>This claim has nothing on it any more.</Muted><Button title="Back" kind="plain" onPress={() => router.back()} /></Screen>;

  if (draft) {
    const textBoxes = draft.boxes.filter((b) => b.kind === 'text');
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Set up the form' }} />
        <Field label="Name for this form" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} />
        <Label>What goes in each box</Label>
        <Muted>We’ve guessed from the box names. Tap a box to change it. You only do this once.</Muted>
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {textBoxes.map((b, i) => {
            const src = draft.fields[b.name] ?? 'none';
            const label = FORM_SOURCES.find((x) => x.key === src)?.label;
            return (
              <View key={b.name} style={[i > 0 && st.line]}>
                <Pressable accessibilityRole="button" onPress={() => setOpen(open === b.name ? null : b.name)} style={st.row}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={st.name}>{b.name}</Text>
                    <Text style={[st.pick, src === 'none' && { color: colours.muted }]}>{label}{src !== 'none' ? `: ${formValue(src, c, claimant || 'Your name', new Date()).split('\n')[0]}` : ''}</Text>
                  </View>
                  <Text style={st.name}>{open === b.name ? '⌃' : '⌄'}</Text>
                </Pressable>
                {open === b.name ? (
                  <View style={st.chips}>
                    {FORM_SOURCES.map((o) => (
                      <Pressable key={o.key} accessibilityRole="button" onPress={() => { setDraft({ ...draft, fields: { ...draft.fields, [b.name]: o.key } }); setOpen(null); }}
                        style={[st.chip, o.key === src && st.chipOn]}>
                        <Text style={[st.chipText, o.key === src && { color: '#fff' }]}>{o.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
        {draft.boxes.length > textBoxes.length ? <Muted>{draft.boxes.length - textBoxes.length} tick boxes or signature boxes are left for you to do.</Muted> : null}
        <Button title="Save this form" onPress={saveDraft} />
        <Button title="Cancel" kind="plain" onPress={() => setDraft(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Their claim form' }} />
      <Card style={{ gap: 4 }}>
        <Title>Fill in your school’s or company’s form</Title>
        <Muted>If they give you their own claim form as a PDF you can type into, upload it once. We fill in your name, the dates, the total and the list of purchases for “{c.name}”, then you download it, check it and send it.</Muted>
      </Card>
      {!claimant ? <Muted>Tip: add your name on the claim page so it goes on the form.</Muted> : null}
      {state.claimForms.length ? (
        <>
          <Label>Your forms</Label>
          {state.claimForms.map((f) => (
            <Card key={f.id} style={{ gap: 8 }}>
              <Text style={st.name}>📝 {f.name}</Text>
              <Button title={busy ? 'Filling it in…' : 'Fill in for this claim'} disabled={busy} onPress={() => fill(f)} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Pressable accessibilityRole="button" onPress={() => setDraft({ id: f.id, name: f.name, dataUrl: null, boxes: Object.keys(f.fields).map((name) => ({ name, kind: 'text' })), fields: f.fields })}>
                  <Text style={st.link}>Change what goes in the boxes</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => update((s) => ({ ...s, claimForms: s.claimForms.filter((x) => x.id !== f.id) }))}>
                  <Text style={[st.link, { color: colours.danger }]}>Remove</Text>
                </Pressable>
              </View>
            </Card>
          ))}
        </>
      ) : null}
      <Button title={state.claimForms.length ? 'Upload another form' : '⬆️  Upload their PDF form'} kind={state.claimForms.length ? 'plain' : 'primary'} onPress={upload} />
      {msg ? <Text style={st.msg}>{msg}</Text> : null}
      <Muted>The form stays on this device. Scanned paper forms can’t be filled in yet.</Muted>
    </Screen>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  pick: { fontSize: 14, color: colours.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 12 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: colours.line },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { fontSize: 13, color: colours.text },
  link: { fontSize: 14, color: colours.accent, fontWeight: '600' },
  msg: { fontSize: 14, color: colours.text, fontWeight: '600' },
});
