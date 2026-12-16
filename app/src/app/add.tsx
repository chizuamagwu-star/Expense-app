import * as ImagePicker from 'expo-image-picker';
import { applyItemRules } from '@/domain/itemMoves';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { manualExpense, receiptExpense } from '@/domain/manualEntry';
import { format, money, parseAmountToken } from '@/domain/money';
import { suggestFromHistory } from '@/domain/prices';
import { parseQuickAdd, QuickAddError } from '@/domain/quickAdd';
import { checkReceipt, editLine, Journey, ParsedReceipt } from '@/domain/receipt';
import { dailyTotals, expensesOn, mergeReceiptParts } from '@/domain/days';
import { dayKey, dayLabel, momentOn, monthOf, receiptDay, shiftDay } from '@/domain/month';
import { ExpenseRow } from '@/components/Spending';
import { ukMerchants } from '@/domain/merchants';
import { Expense, Source } from '@/domain/types';
import { setPurchaseWork } from '@/domain/work';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { PhotoKind } from '@/domain/photoReading';
import { readPhoto, syncSharedPrices } from '@/services/sharedServer';
import { getState, update } from '@/state/store';
import { DayPicker } from '@/components/RangePicker';
import { savePhotos } from '@/services/photos';
import { SideNote } from '@/components/SideNote';
import { showVatNumber } from '@/domain/vat';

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


export default function AddScreen() {
  const params = useLocalSearchParams<{ day?: string; claim?: string; mode?: string }>();
  // Opened from a claim: everything saved here goes on that claim as work.
  const claimId = typeof params.claim === 'string' && getState().trips.some((t) => t.id === params.claim) ? params.claim : null;
  const startDay = receiptDay(params.day, new Date()) ?? dayKey(new Date());
  const [mode, setMode] = useState<Mode>(() => (OPTIONS.some((o) => o.mode === params.mode) ? (params.mode as Mode) : 'choose'));
  const [photo, setPhoto] = useState<{ uri: string; ratio: number } | null>(null);
  const [fullPhoto, setFullPhoto] = useState(false);
  const [photoCount, setPhotoCount] = useState(0);
  // The photos themselves, kept on the phone with the purchase as evidence for work claims.
  const [photoData, setPhotoData] = useState<string[]>([]);
  const [showDay, setShowDay] = useState(false);
  const [readOk, setReadOk] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null);
  const [readNote, setReadNote] = useState<string | null>(null);
  // Where a taxi, train or flight went, read from the receipt; you check it before saving.
  const [journey, setJourney] = useState<Journey | null>(null);
  const [what, setWhat] = useState('');
  const [price, setPrice] = useState('');
  const [where, setWhere] = useState('');
  const [day, setDay] = useState(startDay);
  const [dayFromReceipt, setDayFromReceipt] = useState(false);
  const [pickingDay, setPickingDay] = useState(false);
  const [quick, setQuick] = useState('');
  const [error, setError] = useState<string | null>(null);

  const pence = parseAmountToken(price.trim());
  const shopName = where.trim() ? ukMerchants.match(where)?.name ?? where.trim() : null;
  const hint = useMemo(() => (what.trim().length > 1 ? suggestFromHistory(getState().expenses, what, shopName) : null), [what, shopName]);

  /** append: a second photo of the same long receipt, joined onto the first. */
  async function pick(kind: PhotoKind, from: 'camera' | 'library', append = false) {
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
    const first = append ? parsed : null;
    const dataUrl = asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : null;
    if (append) { setPhotoCount((n) => n + 1); if (dataUrl) setPhotoData((d) => [...d, dataUrl]); }
    else {
      setPhotoData(dataUrl ? [dataUrl] : []);
      setPhoto({ uri: asset.uri, ratio: asset.width && asset.height ? asset.width / asset.height : 3 / 4 });
      setPhotoCount(1); setParsed(null); setJourney(null);
    }
    setReadNote(null); setReadOk(false); setEditing(null);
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
      const receipt = first && reading.receipt ? mergeReceiptParts(first, reading.receipt) : reading.receipt;
      const amount = receipt?.totalPence ?? reading.amountPence;
      if (amount !== null) setPrice((amount / 100).toFixed(2));
      if (receipt) {
        if (kind === 'receipt') setParsed(receipt);
        if (kind === 'receipt' && receipt.journey) setJourney(receipt.journey);
        const shop = receipt.merchant ?? receipt.merchantRaw;
        if (shop) setWhere(shop);
        const printed = receiptDay(receipt.date, new Date());
        if (printed) { setDay(printed); setDayFromReceipt(true); }
      }
      setReadOk(true);
      setReadNote(kind === 'item-photo' ? 'Check the name, then add what you paid.' : null);
    } finally { setReading(false); }
  }

  function onClaim(e: Expense): Expense { return claimId ? { ...setPurchaseWork(e, true), tripId: claimId } : e; }
  function withJourney(e: Expense): Expense {
    const from = journey?.from?.trim(), to = journey?.to?.trim();
    return from || to ? { ...e, travel: { ...(from ? { from } : {}), ...(to ? { to } : {}), ...(journey?.returnTrip ? { returnTrip: true } : {}) } } : e;
  }

  function when(): Date { return momentOn(day, new Date()); }
  const sameDayKey = dayKey(when());
  const sameDay = expensesOn(getState().expenses, sameDayKey);
  const sameDayTotal = dailyTotals(getState().expenses, monthOf(when())).get(Number(sameDayKey.slice(8))) ?? 0;

  function save() {
    if (pence === null || pence <= 0) { setError('Add the amount, for example 4.50'); return; }
    const source: Source = mode === 'typed' || mode === 'choose' ? 'manual' : mode;
    const expense = mode === 'receipt' && parsed?.items.length
      ? receiptExpense({ ...parsed, totalPence: pence, merchant: shopName, merchantRaw: where.trim() || parsed.merchantRaw }, when())
      : manualExpense({ what: what.trim() || (mode === 'till-screen' ? 'Card payment' : mode === 'receipt' ? 'Shopping' : ''), pricePence: pence, where, occurredAt: when(), source });
    update((s) => ({ ...s, expenses: [...s.expenses, onClaim({ ...withJourney(applyItemRules(expense, s.itemRules)), photoCount: isPhoto ? photoData.length : 0 })] }));
    if (isPhoto) void savePhotos(expense.id, photoData);
    if (expense.items.some((i) => i.productKey)) void syncSharedPrices();
    // A receipt with several items on a claim: straight to its Work | Mine list. Back from there returns to the claim.
    if (claimId && expense.items.length > 1) router.replace({ pathname: '/expense/[id]', params: { id: expense.id, sort: '1' } });
    else router.back();
  }

  function saveQuick() {
    try {
      const q = parseQuickAdd(quick);
      // "yesterday" in the text wins; otherwise the day this screen was opened for.
      const d = q.daysAgo ? (() => { const x = new Date(); x.setDate(x.getDate() - q.daysAgo); return x; })() : momentOn(startDay, new Date());
      const words = q.description.split(' ');
      const shop = words.length && ukMerchants.match(q.description) ? q.description : '';
      const e = manualExpense({ what: shop ? '' : q.description, pricePence: q.pence, where: shop, occurredAt: d, isWork: q.isWork });
      update((s) => ({ ...s, expenses: [...s.expenses, onClaim(e)] }));
      router.back();
    } catch (e) {
      const reason = e instanceof QuickAddError ? e.reason : 'empty';
      setError(reason === 'moreThanOneAmount' ? 'Use just one amount, for example "12 haircut"' : 'Add an amount, for example "cash 12 haircut"');
    }
  }

  if (mode === 'choose') {
    return (
      <Screen>
        <SideNote claim={claimId} />
        {startDay !== dayKey(new Date()) ? (
          <Card style={st.noteCard}><Text style={st.noteText}>Adding to {dayLabel(startDay, new Date())}. A receipt’s own date still wins if it shows one.</Text></Card>
        ) : null}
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
    setMode('choose'); setPhoto(null); setPhotoData([]); setParsed(null); setJourney(null); setReadNote(null); setReadOk(false); setEditing(null); setError(null);
  }

  const isPhoto = mode === 'receipt' || mode === 'till-screen' || mode === 'item-photo';
  if (isPhoto && !photo) {
    const t = SNAP_TIPS[mode];
    return (
      <Screen>
        <SideNote claim={claimId} />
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
      <SideNote claim={claimId} />
      {photo ? (
        <Pressable onPress={() => setFullPhoto(true)} accessibilityLabel="See the whole photo">
          <Image source={{ uri: photo.uri }} style={[st.photo, { aspectRatio: photo.ratio }]} resizeMode="contain" />
          <Text style={st.photoHint}>{photoCount > 1 ? `${photoCount} photos of this receipt · ` : ''}Tap to see it full size</Text>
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
      {isPhoto && photo && !reading ? <Button title="Retake photo" kind="plain" onPress={() => { setPhoto(null); setPhotoData([]); setParsed(null); setJourney(null); setReadOk(false); setReadNote(null); }} /> : null}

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
          <Muted>{dayLabel(day, new Date())}{dayFromReceipt ? ' (from your receipt)' : ''}</Muted>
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
                  <Text style={[st.lineText, i.pricePence < 0 && { color: colours.accent }]}>
                    {i.offPence ? <Text style={st.offText}>{format(money(i.offPence))} off · </Text> : null}{format(money(i.pricePence))}
                  </Text>
                </Pressable>
              )))}
            </View>
          ) : null}
          {parsed?.adjustments?.length ? (
            <Muted>Shared across the items: {parsed.adjustments.map((a) => `${a.name} ${a.pence < 0 ? '−' : '+'}${format(money(Math.abs(a.pence)))}`).join(', ')}</Muted>
          ) : null}
          {parsed?.vatPence ? <Muted>VAT included: {format(money(parsed.vatPence))}</Muted> : null}
          {parsed?.vatNumber ? <Muted>VAT number: {showVatNumber(parsed.vatNumber)}</Muted>
            : parsed?.vatNumber === null && claimId ? <Text style={{ fontSize: 13, color: colours.warn }}>No VAT number on this receipt, so the VAT can’t be reclaimed. Ask the shop for a VAT receipt if you can.</Text> : null}
          {journey ? (
            <View style={{ gap: 6, marginTop: 6 }}>
              <Muted>Journey, from your receipt. Fix it if it’s wrong.</Muted>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Field label="From" value={journey.from ?? ''} onChangeText={(from) => setJourney({ ...journey, from })} /></View>
                <View style={{ flex: 1 }}><Field label="To" value={journey.to ?? ''} onChangeText={(to) => setJourney({ ...journey, to })} /></View>
              </View>
              {journey.returnTrip ? <Muted>Return journey</Muted> : null}
            </View>
          ) : null}
          {check ? (
            <Text style={[st.check, !check.addsUp && { color: colours.warn }]}>
              {check.addsUp ? '✓ The items add up to the total.'
                : `The items add up to ${format(money(check.itemsPence))}, ${format(money(Math.abs(check.differencePence)))} ${check.differencePence > 0 ? 'less' : 'more'} than the total. Check for a missing or misread line.`}
            </Text>
          ) : null}
          {mode === 'receipt' && parsed ? (
            <View style={st.moreRow}>
              <Muted>Receipt too long for one photo?</Muted>
              <Pressable onPress={() => pick('receipt', 'camera', true)}><Text style={st.moreLink}>Snap the rest</Text></Pressable>
              <Pressable onPress={() => pick('receipt', 'library', true)}><Text style={st.moreLink}>Choose</Text></Pressable>
            </View>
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
      <View style={st.dayStep}>
        <Pressable accessibilityLabel="Day before" onPress={() => { setDay(shiftDay(day, -1)); setDayFromReceipt(false); }}><Text style={st.arrow}>‹</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose the day on a calendar" onPress={() => setPickingDay(!pickingDay)} style={{ alignItems: 'center', flex: 1 }}>
          <Text style={st.dayText}>{dayLabel(day, new Date())} 📅</Text>
          {dayFromReceipt ? <Muted>From your receipt</Muted> : null}
        </Pressable>
        <Pressable accessibilityLabel="Day after" disabled={day >= dayKey(new Date())} onPress={() => { setDay(shiftDay(day, 1)); setDayFromReceipt(false); }}>
          <Text style={[st.arrow, day >= dayKey(new Date()) && { opacity: 0.25 }]}>›</Text>
        </Pressable>
      </View>
      {pickingDay ? <DayPicker day={day} onCancel={() => setPickingDay(false)} onPick={(d) => { setDay(d); setDayFromReceipt(false); setPickingDay(false); }} /> : null}
      <View style={st.chips}>
        {[['Today', dayKey(new Date())], ['Yesterday', shiftDay(dayKey(new Date()), -1)]].map(([label, d]) => (
          <Pressable key={label} onPress={() => { setDay(d); setDayFromReceipt(false); }} style={[st.chip, day === d && st.chipOn]}>
            <Text style={[st.chipText, day === d && { color: 'white' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {sameDay.length ? (
        <Pressable onPress={() => setShowDay(!showDay)}>
          <Text style={st.already}>
            Already spent that day: {format(money(sameDayTotal))} ({sameDay.length} {sameDay.length === 1 ? 'purchase' : 'purchases'}) {showDay ? '▴' : '▾'}
          </Text>
        </Pressable>
      ) : null}
      {showDay && sameDay.length ? <Card style={{ gap: 0, paddingVertical: 2 }}>{sameDay.map((e, i) => <ExpenseRow key={e.id} e={e} first={i === 0} />)}</Card> : null}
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
  offText: { fontSize: 13, color: colours.accent },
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
  already: { color: colours.accent, fontSize: 15, fontWeight: '600' },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6 },
  moreLink: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  dayStep: { flexDirection: 'row', alignItems: 'center', backgroundColor: colours.card, borderRadius: 12, borderWidth: 1, borderColor: colours.line },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 16, paddingVertical: 4 },
  dayText: { fontSize: 17, fontWeight: '600', color: colours.text },
});
