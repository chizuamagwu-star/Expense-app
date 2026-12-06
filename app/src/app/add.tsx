import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { manualExpense, receiptExpense } from '@/domain/manualEntry';
import { format, money, parseAmountToken } from '@/domain/money';
import { suggestFromHistory } from '@/domain/prices';
import { parseQuickAdd, QuickAddError } from '@/domain/quickAdd';
import { ParsedReceipt } from '@/domain/receipt';
import { ukMerchants } from '@/domain/merchants';
import { Source } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { PhotoKind } from '@/domain/photoReading';
import { readPhoto } from '@/services/sharedServer';
import { getState, update } from '@/state/store';

type Mode = 'choose' | PhotoKind | 'typed';

const OPTIONS: { mode: Mode; icon: string; title: string; detail: string }[] = [
  { mode: 'receipt', icon: '🧾', title: 'Snap a receipt', detail: 'The whole shop, split by item' },
  { mode: 'till-screen', icon: '💳', title: 'Snap the till or card machine', detail: 'Just the amount you paid' },
  { mode: 'item-photo', icon: '📦', title: 'Snap the item', detail: 'Then add what you paid' },
  { mode: 'typed', icon: '⌨️', title: 'Type it in', detail: 'What, how much and where' },
];

const DAY_CHOICES = ['Today', 'Yesterday', '2 days ago', '3 days ago'];

export default function AddScreen() {
  const [mode, setMode] = useState<Mode>('choose');
  const [photo, setPhoto] = useState<string | null>(null);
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

  async function snap(kind: PhotoKind) {
    setMode(kind); setError(null);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true };
    let result: ImagePicker.ImagePickerResult;
    if (Platform.OS === 'web') {
      result = await ImagePicker.launchImageLibraryAsync(options);
    } else {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      result = permission.granted ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    }
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    setPhoto(asset.uri);
    setReadNote(null);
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
      setReadNote(kind === 'item-photo' ? 'Check the name, then add what you paid.' : 'Check these details, then save.');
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
          <Pressable key={o.mode} onPress={() => (o.mode === 'typed' ? setMode('typed') : snap(o.mode as PhotoKind))}>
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

  const isItem = mode === 'item-photo' || mode === 'typed';
  return (
    <Screen>
      {photo ? <Image source={{ uri: photo }} style={st.photo} resizeMode="cover" /> : null}
      {reading ? <Muted>Reading the photo…</Muted> : null}
      {readNote && !reading ? <Muted>{readNote}</Muted> : null}
      {parsed?.items.length ? (
        <Card style={{ gap: 4 }}>
          <Label>{parsed.items.length} items found</Label>
          {parsed.items.slice(0, 12).map((i, n) => (
            <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Muted>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.name}</Muted>
              <Muted>{format(money(i.pricePence))}</Muted>
            </View>
          ))}
          {parsed.items.length > 12 ? <Muted>and {parsed.items.length - 12} more</Muted> : null}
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
      <Button title="Save" onPress={save} />
      <Button title="Back" kind="plain" onPress={() => { setMode('choose'); setPhoto(null); setParsed(null); setReadNote(null); setError(null); }} />
    </Screen>
  );
}

const st = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  optionIcon: { fontSize: 28 },
  chevron: { fontSize: 22, color: colours.muted },
  photo: { width: '100%', height: 220, borderRadius: 14, backgroundColor: colours.line },
  hint: { backgroundColor: colours.accentSoft, borderColor: colours.accentSoft },
  hintText: { color: colours.accent, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
  error: { color: colours.danger, fontSize: 14 },
});
