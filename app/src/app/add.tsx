import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { manualExpense, receiptExpense } from '@/domain/manualEntry';
import { format, money, parseAmountToken } from '@/domain/money';
import { suggestFromHistory } from '@/domain/prices';
import { parseQuickAdd, QuickAddError } from '@/domain/quickAdd';
import { checkReceipt, editLine, ParsedReceipt } from '@/domain/receipt';
import { ukMerchants } from '@/domain/merchants';
import { Source } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { PhotoKind } from '@/domain/photoReading';
import { readPhoto, syncSharedPrices } from '@/services/sharedServer';
import { getState, update } from '@/state/store';

type Mode = 'choose' | PhotoKind | 'typed';

const OPTIONS: { mode: Mode; icon: string; title: string; detail: string }[] = [
  { mode: 'receipt', icon: '🧾', title: 'Snap a receipt', detail: 'The whole shop, split by item' },
  { mode: 'till-screen', icon: '💳', title: 'Snap the till or card machine', detail: 'Just the amount you paid' },
  { mode: 'item-photo', icon: '📦', title: 'Snap the item', detail: 'Then add what you paid' },
  { mode: 'typed', icon: '⌨️', title: 'Type it in', detail: 'What, how much and where' },
];

const SNAP_TIPS: Record<PhotoKind, { title: string; tip: string; reading: string }> = {
  receipt: { title: 'Snap a receipt', tip: 'Lay it flat and get the whole receipt in, top to bottom.', reading: 'Reading your receipt…' },
  'till-screen': { title: 'Snap the till or card machine', tip: 'Make sure the amount is clear and not glaring.', reading: 'Reading the amount…' },
  'item-photo': { title: 'Snap the item', tip: 'Get the name and size on the pack in view.', reading: 'Working out what it is…' },
};

const DAY_CHOICES = ['Today', 'Yesterday', '2 days ago', '3 days ago'];

export default function AddScreen() {
  const [mode, setMode] = useState<Mode>('choose');
  const [photo, setPhoto] = useState<{ uri: string; ratio: number } | null>(null);
  const [fullPhoto, setFullPhoto] = useState(false);
  const [readOk, setReadOk] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null);
  const [readNote, setReadNote] = useState<string | null>(null);
  const [what, setWhat] = useState('');
  const [price, setPrice] = useState('');
  const [where, setWhere] = useState('');
  const [daysAgo, setDaysAgo] = useState(0);
  const [quick, setQuick] = useState('');
  const [error, setError] = useState<string | null>(null);

  const pence = parseAmountToken(price.trim());
  const shopName = where.trim() ? ukMerchants.match(where)?.name ?? where.trim() : null;
  const hint = useMemo(() => (what.trim().length > 1 ? suggestFromHistory(getState().expenses, what, shopName) : null), [what, shopName]);

  async function pick(kind: PhotoKind, from: 'camera' | 'library') {
    setError(null);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true, cameraType: ImagePicker.CameraType.back };
    let result: ImagePicker.ImagePickerResult;
    if (from === 'camera' && Platform.OS !== 'web') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) { setError('Camera access is off. Choose a photo instead, or allow the camera in Settings.'); return; }
    }
    result = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets?.length) return; // the choice buttons stay on screen
    const asset = result.assets[0];
    setPhoto({ uri: asset.uri, ratio: asset.width && asset.height ? asset.width / asset.height : 3 / 4 });
    setReadNote(null); setReadOk(false); setParsed(null); setEditing(null);
    if (!asset.base64) return;
    setReading(true);
    try {
      const r = await readPhoto(asset.base64, asset.mimeType ?? 'image/jpeg', kind);
      if (!r.ok) {
        setReadNote(r.reason === 'notConnected' ? 'Reading photos automatically isn’t switched on yet, so please fill in the details below.'
          : r.reason === 'dailyLimit' ? 'Lots of photos today, so please type the details for this one.'
          : 'Couldn’t read that photo. Please fill in the details below.');
        return;
      }
      const { reading } = r;
      if (!reading.readable) { setReadNote('That photo was hard to read. Try again in better light, or type the details.'); return; }
      if (reading.itemName) setWhat(reading.itemName);
      if (reading.amountPence !== null) setPrice((reading.amountPence / 100).toFixed(2));
      if (reading.receipt) {
        if (kind === 'receipt') setParsed(reading.receipt);
        const shop = reading.receipt.merchant ?? reading.receipt.merchantRaw;
        if (shop) setWhere(shop);
        if (reading.receipt.date) {
          const days = Math.round((Date.now() - Date.parse(reading.receipt.date)) / 86_400_000);
          if (days >= 0 && days < DAY_CHOICES.length) setDaysAgo(days);
        }
      }
      setReadOk(true);
      setReadNote(kind === 'item-photo' ? 'Check the name, then add what you paid.' : null);
    } finally { setReading(false); }
  }

  function when(): Date { const d = new Date(); d.setDate(d.getDate() - daysAgo); return d; }

  function save() {
    if (pence === null || pence <= 0) { setError('Add the amount, for example 4.50'); return; }
    const source: Source = mode === 'typed' || mode === 'choose' ? 'manual' : mode;
    const expense = mode === 'receipt' && parsed?.items.length
      ? receiptExpense({ ...parsed, totalPence: pence, merchant: shopName, merchantRaw: where.trim() || parsed.merchantRaw }, when())
      : manualExpense({ what: what.trim() || (mode === 'till-screen' ? 'Card payment' : mode === 'receipt' ? 'Shopping' : ''), pricePence: pence, where, occurredAt: when(), source });
    update((s) => ({ ...s, expenses: [...s.expenses, expense] }));
    if (expense.items.some((i) => i.productKey)) void syncSharedPrices();
    router.back();
  }

  function saveQuick() {
    try {
      const q = parseQuickAdd(quick);
      const d = new Date(); d.setDate(d.getDate() - q.daysAgo);
      const words = q.description.split(' ');
      const shop = words.length && ukMerchants.match(q.description) ? q.description : '';
      const e = manualExpense({ what: shop ? '' : q.description, pricePence: q.pence, where: shop, occurredAt: d, isWork: q.isWork });
      update((s) => ({ ...s, expenses: [...s.expenses, e] }));
      router.back();
    } catch (e) {
      const reason = e instanceof QuickAddError ? e.reason : 'empty';
      setError(reason === 'moreThanOneAmount' ? 'Use just one amount, for example "12 haircut"' : 'Add an amount, for example "cash 12 haircut"');
    }
  }

  if (mode === 'choose') {
    return (
      <Screen>
        {OPTIONS.map((o) => (
          <Pressable key={o.mode} onPress={() => { setError(null); setMode(o.mode); }}>
            <Card style={st.option}>
              <Text style={st.optionIcon}>{o.icon}</Text>
              <View style={{ flex: 1 }}><Title>{o.title}</Title><Muted>{o.detail}</Muted></View>
              <Text style={st.chevron}>›</Text>
            </Card>
          </Pressable>
        ))}
        <Label>Or in one line</Label>
        <Field label="" placeholder='e.g. "cash 12 haircut" or "Tesco 23.40 yesterday"' value={quick} onChangeText={setQuick} onSubmitEditing={saveQuick} returnKeyType="done" />
        {quick.trim() ? <Button title="Add" onPress={saveQuick} /> : null}
        {error ? <Text style={st.error}>{error}</Text> : null}
      </Screen>
    );
  }

  function backToChoices() {
    setMode('choose'); setPhoto(null); setParsed(null); setReadNote(null); setReadOk(false); setEditing(null); setError(null);
  }

  const isPhoto = mode === 'receipt' || mode === 'till-screen' || mode === 'item-photo';
  if (isPhoto && !photo) {
    const t = SNAP_TIPS[mode];
    return (
      <Screen>
        <Title>{t.title}</Title>
        <Muted>{t.tip}</Muted>
        <Pressable onPress={() => pick(mode, 'camera')}>
          <Card style={st.bigChoice}><Text style={st.optionIcon}>📷</Text><Title>Take a photo</Title></Card>
        </Pressable>
        <Pressable onPress={() => pick(mode, 'library')}>
          <Card style={st.bigChoice}><Text style={st.optionIcon}>🖼️</Text><Title>Choose from my photos</Title></Card>
        </Pressable>
        {error ? <Text style={st.error}>{error}</Text> : null}
        <Button title="Type it in instead" kind="plain" onPress={() => { setError(null); setMode('typed'); }} />
        <Button title="Back" kind="plain" onPress={backToChoices} />
      </Screen>
    );
  }

  const isItem = mode === 'item-photo' || mode === 'typed';
  const check = parsed ? checkReceipt(parsed.items, pence) : null;
  return (
    <Screen>
      {photo ? (
        <Pressable onPress={() => setFullPhoto(true)} accessibilityLabel="See the whole photo">
          <Image source={{ uri: photo.uri }} style={[st.photo, { aspectRatio: photo.ratio }]} resizeMode="contain" />
          <Text style={st.photoHint}>Tap to see it full size</Text>
        </Pressable>
      ) : null}
      {photo ? (
        <Modal visible={fullPhoto} transparent animationType="fade" onRequestClose={() => setFullPhoto(false)}>
          <Pressable style={st.fullBack} onPress={() => setFullPhoto(false)}>
            <Image source={{ uri: photo.uri }} style={st.fullPhoto} resizeMode="contain" />
            <Text style={st.fullClose}>Tap anywhere to close</Text>
          </Pressable>
        </Modal>
      ) : null}
      {isPhoto && photo && !reading ? <Button title="Retake photo" kind="plain" onPress={() => { setPhoto(null); setParsed(null); setReadOk(false); setReadNote(null); }} /> : null}

      {reading && isPhoto ? (
        <Card style={st.readingCard}>
          <ActivityIndicator color={colours.accent} />
          <View style={{ flex: 1 }}><Title>{SNAP_TIPS[mode].reading}</Title><Muted>This takes a few seconds.</Muted></View>
        </Card>
      ) : null}
      {readNote && !reading ? <Card style={st.noteCard}><Text style={st.noteText}>{readNote}</Text></Card> : null}

      {readOk && !reading && mode !== 'item-photo' ? (
        <Card style={{ gap: 6 }}>
          <Label>Here’s what we read</Label>
          <Title>{shopName ?? 'Shop not found'}{pence !== null ? ` · ${format(money(pence))}` : ''}</Title>
          <Muted>{DAY_CHOICES[daysAgo]}</Muted>
          {parsed?.items.length ? (
            <View style={{ gap: 2, marginTop: 6 }}>
              <Muted>{parsed.items.length} {parsed.items.length === 1 ? 'item' : 'items'}. Tap one to fix it.</Muted>
              {parsed.items.map((i, n) => (editing === n ? (
                <LineEditor key={n} name={i.name} pricePence={i.pricePence} onDone={(name, p) => {
                  setParsed(editLine(parsed, n, { ...i, name, pricePence: p })); setEditing(null);
                }} />
              ) : (
                <Pressable key={n} onPress={() => setEditing(n)} style={st.line}>
                  <Text style={st.lineText} numberOfLines={1}>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.name}</Text>
                  <Text style={[st.lineText, i.pricePence < 0 && { color: colours.accent }]}>{format(money(i.pricePence))}</Text>
                </Pressable>
              )))}
            </View>
          ) : null}
          {check ? (
            <Text style={[st.check, !check.addsUp && { color: colours.warn }]}>
              {check.addsUp ? '✓ The items add up to the total.'
                : `The items add up to ${format(money(check.itemsPence))}, ${format(money(Math.abs(check.differencePence)))} ${check.differencePence > 0 ? 'less' : 'more'} than the total. Check for a missing or misread line.`}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {isItem ? <Field label="What did you buy?" placeholder="e.g. Oat milk" value={what} onChangeText={setWhat} autoFocus={mode === 'typed'} /> : null}
      <Field label={mode === 'receipt' ? 'Total' : 'Price'} placeholder="£0.00" keyboardType="decimal-pad" value={price} onChangeText={setPrice} />
      {hint && !price ? (
        <Pressable onPress={() => setPrice((hint.pricePence / 100).toFixed(2))}>
          <Card style={st.hint}>
            <Text style={st.hintText}>
              {hint.basis === 'yourLastPurchase' ? `You paid ${format(money(hint.pricePence))} at ${hint.shop} last time.` : `You usually pay about ${format(money(hint.pricePence))}.`} Tap to use it.
            </Text>
          </Card>
        </Pressable>
      ) : null}
      <Field label="Where?" placeholder="e.g. Lidl, Peckham" value={where} onChangeText={setWhere} />
      <Label>When?</Label>
      <View style={st.chips}>
        {DAY_CHOICES.map((c, i) => (
          <Pressable key={c} onPress={() => setDaysAgo(i)} style={[st.chip, daysAgo === i && st.chipOn]}>
            <Text style={[st.chipText, daysAgo === i && { color: 'white' }]}>{c}</Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text style={st.error}>{error}</Text> : null}
      <Button title={readOk ? 'Looks right, save' : 'Save'} onPress={save} disabled={reading} />
      <Button title="Back" kind="plain" onPress={backToChoices} />
    </Screen>
  );
}

function LineEditor({ name, pricePence, onDone }: { name: string; pricePence: number; onDone: (name: string, pricePence: number) => void }) {
  const [n, setN] = useState(name);
  const [p, setP] = useState((pricePence / 100).toFixed(2));
  const parsedPrice = parseAmountToken(p.trim().replace(/^-/, ''));
  const finish = () => onDone(n, parsedPrice === null ? pricePence : (p.trim().startsWith('-') ? -parsedPrice : parsedPrice));
  return (
    <View style={st.editRow}>
      <TextInput style={[st.editInput, { flex: 1, minWidth: 0 }]} value={n} onChangeText={setN} autoFocus placeholder="Item (clear to remove)" />
      <TextInput style={[st.editInput, { width: 68 }]} value={p} onChangeText={setP} keyboardType="numbers-and-punctuation" onSubmitEditing={finish} />
      <Pressable onPress={finish} style={st.editDone}><Text style={{ color: 'white', fontWeight: '600' }}>Done</Text></Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  optionIcon: { fontSize: 28 },
  chevron: { fontSize: 22, color: colours.muted },
  photo: { width: '100%', maxHeight: 320, borderRadius: 14, backgroundColor: colours.line },
  photoHint: { textAlign: 'center', color: colours.muted, fontSize: 13, marginTop: 4 },
  fullBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', padding: 12 },
  fullPhoto: { width: '100%', height: '88%' },
  fullClose: { color: 'white', marginTop: 10, fontSize: 14 },
  bigChoice: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 22 },
  readingCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colours.accentSoft, borderColor: colours.accentSoft },
  noteCard: { backgroundColor: colours.warnSoft, borderColor: colours.warnSoft },
  noteText: { color: colours.warn, fontSize: 15 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colours.line },
  lineText: { fontSize: 15, color: colours.text, flexShrink: 1 },
  check: { marginTop: 6, fontSize: 14, color: colours.accent },
  editRow: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingVertical: 4 },
  editInput: { borderWidth: 1, borderColor: colours.line, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 15, backgroundColor: colours.card },
  editDone: { backgroundColor: colours.accent, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  hint: { backgroundColor: colours.accentSoft, borderColor: colours.accentSoft },
  hintText: { color: colours.accent, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
  error: { color: colours.danger, fontSize: 14 },
});
