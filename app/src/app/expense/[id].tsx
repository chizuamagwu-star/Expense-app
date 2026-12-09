import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { visitNumber } from '@/domain/insights';
import { ShopLine } from '@/components/ShopSheet';
import { withRule } from '@/domain/categoriser';
import { deleteExpense, editExpense } from '@/domain/days';
import { itemCategory, moveItem, receiptCategories, removeBoughtItem } from '@/domain/itemMoves';
import * as ImagePicker from 'expo-image-picker';
import { AddBought } from '@/components/AddBought';
import { allLinesWork, personalPence, setLineWork, setPurchaseWork, workPence } from '@/domain/work';
import { addPhoto, deletePhotos } from '@/services/photos';
import { DayPicker } from '@/components/RangePicker';
import { format, money, parseAmountToken } from '@/domain/money';
import { dayKey, dayTitle } from '@/domain/month';
import { CATEGORIES } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { categoryIcons, colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** Change or delete one purchase. */
export default function EditExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useAppState();
  const e = state.expenses.find((x) => x.id === id);
  const [amount, setAmount] = useState(e ? (e.amountPence / 100).toFixed(2) : '');
  const [shop, setShop] = useState(e?.merchant ?? '');
  const [category, setCategory] = useState(e?.category ?? null);
  const [when, setWhen] = useState(e ? new Date(e.occurredAt) : new Date());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [movingItem, setMovingItem] = useState<string | null>(null);
  const [showWhole, setShowWhole] = useState(false);
  const [pickingDay, setPickingDay] = useState(false);

  const trip = e?.tripId ? state.trips.find((t) => t.id === e.tripId) : null;

  async function attachPhoto() {
    if (!e) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a?.base64) return;
    const n = await addPhoto(e.id, `data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64}`);
    update((s) => ({ ...s, expenses: s.expenses.map((x) => (x.id === e.id ? { ...x, photoCount: n } : x)) }));
  }

  if (!e) return <Screen><Muted>This purchase has been deleted.</Muted><Button title="Back" kind="plain" onPress={() => router.back()} /></Screen>;

  const moveDay = (n: number) => { const d = new Date(when); d.setDate(d.getDate() + n); if (d.getTime() <= Date.now()) setWhen(d); };

  function save() {
    const pence = parseAmountToken(amount.trim().replace(/^-/, ''));
    if (pence === null || pence === 0) { setError('Add the amount, for example 4.50'); return; }
    const signed = amount.trim().startsWith('-') ? -pence : pence;
    const merchant = shop.trim() || null;
    update((s) => {
      let next = editExpense(s, e!.id, { amountPence: signed, merchant, category, occurredAt: when.toISOString() });
      // Your correction is remembered for this shop, and always beats the automatic guess.
      if (merchant && category && category !== e!.category) next = { ...next, rules: withRule(next.rules, merchant, category, e!.isWork) };
      return next;
    });
    router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Purchase' }} />
      <Field label="Amount" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Field label="Where?" placeholder="Shop" value={shop} onChangeText={setShop} />
      <ShopLine e={e} visit={e.isWork && !personalPence(e) ? 0 : visitNumber(state.expenses, e)} />
      <Label>When?</Label>
      <View style={st.dayRow}>
        <Pressable accessibilityLabel="Day before" onPress={() => moveDay(-1)}><Text style={st.arrow}>‹</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose the day on a calendar" onPress={() => setPickingDay(!pickingDay)}>
          <Title>{dayTitle(when)} 📅</Title>
        </Pressable>
        <Pressable accessibilityLabel="Day after" onPress={() => moveDay(1)} disabled={dayKey(when) >= dayKey(new Date())}>
          <Text style={[st.arrow, dayKey(when) >= dayKey(new Date()) && { opacity: 0.25 }]}>›</Text>
        </Pressable>
      </View>
      {pickingDay ? (
        <DayPicker day={dayKey(when)} onCancel={() => setPickingDay(false)} onPick={(d) => {
          const [y, m, dd] = d.split('-').map(Number);
          const next = new Date(when); next.setFullYear(y, m - 1, dd);
          setWhen(next.getTime() > Date.now() ? new Date() : next); setPickingDay(false);
        }} />
      ) : null}
      {e.items.length ? null : (
        <>
          <Label>Category</Label>
          <View style={st.chips}>
            {CATEGORIES.map((c) => (
              <Pressable key={c} onPress={() => setCategory(c)} style={[st.chip, category === c && st.chipOn]}>
                <Text style={[st.chipText, category === c && { color: 'white' }]}>{categoryIcons[c]} {c}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <Card style={{ gap: 6 }}>
        <View style={st.dayRow}>
          <View style={{ flex: 1 }}>
            <Title>Work expense</Title>
            <Muted>{e.tripId && trip ? `On your trip: ${trip.name}` : 'Goes on a claim, not your limit'}</Muted>
          </View>
          <Switch accessibilityLabel="Work expense" value={e.isWork} trackColor={{ true: colours.accent }}
            onValueChange={(on) => update((s) => ({ ...s, expenses: s.expenses.map((x) => (x.id === e.id ? { ...setPurchaseWork(x, on), tripId: x.tripId ?? null } : x)) }))} />
        </View>
        {e.isWork ? (
          <Text style={st.split}>Claim {format(money(workPence(e)))} · Yours {format(money(personalPence(e)))} · Receipt total {format(money(e.amountPence))}</Text>
        ) : null}
        {e.isWork && !(e.photoCount ?? 0) ? (
          <Pressable accessibilityRole="button" onPress={attachPhoto}><Text style={st.link}>🧾 Add a receipt photo for the claim</Text></Pressable>
        ) : e.isWork ? <Muted>🧾 Receipt photo kept for the claim{(e.photoCount ?? 0) > 1 ? ` (${e.photoCount})` : ''}</Muted> : null}
      </Card>
      {e.items.length ? (() => {
        const split = receiptCategories(e);
        const active = split.some((c) => c.category === filter) ? filter : null;
        const shown = active ? e.items.filter((i) => itemCategory(e, i.id) === active) : e.items;
        return (
          <Card style={{ gap: 8 }}>
            <Title>{e.items.length} items</Title>
            {split.length > 1 ? (
              <View style={st.chips}>
                {[{ category: null as string | null, pence: e.amountPence }, ...split].map((c) => {
                  const on = active === c.category;
                  return (
                    <Pressable key={c.category ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: on }}
                      onPress={() => setFilter(c.category)} style={[st.chip, on && st.chipOn]}>
                      <Text style={[st.chipText, on && { color: 'white' }]}>
                        {c.category ? `${categoryIcons[c.category] ?? '•'} ${c.category}` : 'All'} {format(money(c.pence))}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {e.isWork ? (
              <View style={st.dayRow}>
                <Muted>Switch off anything you paid for yourself.</Muted>
                {e.items.some((i) => i.isWork === false) ? (
                  <Pressable accessibilityRole="button" onPress={() => update((s) => allLinesWork(s, e.id))}><Text style={st.link}>All work</Text></Pressable>
                ) : null}
              </View>
            ) : null}
            <Muted>Tap an item to move it to another category or remove it.</Muted>
            {shown.map((i) => {
              const cat = itemCategory(e, i.id);
              return (
                <View key={i.id} style={st.itemBlock}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Move ${i.product ?? i.name}`} onPress={() => setMovingItem(movingItem === i.id ? null : i.id)} style={st.itemRow}>
                    <View style={{ flexShrink: 1 }}>
                      <Text style={st.itemText} numberOfLines={1}>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.product ?? i.name}</Text>
                      <Muted>{categoryIcons[cat] ?? '•'} {cat}</Muted>
                    </View>
                    <Text style={st.itemText}>{i.pricePence === 0 ? 'no price' : format(money(i.pricePence))}</Text>
                  </Pressable>
                  {e.isWork ? (
                    <View style={st.workRow}>
                      {([[true, 'Work'], [false, 'Mine']] as const).map(([w, label]) => {
                        const on = (i.isWork !== false) === w;
                        return (
                          <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${i.product ?? i.name}: ${label}`} accessibilityState={{ selected: on }}
                            onPress={() => update((s) => setLineWork(s, e.id, i.id, w))} style={[st.wm, on && (w ? st.wmWork : st.wmMine)]}>
                            <Text style={[st.wmText, on && { color: 'white' }]}>{label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                  {movingItem === i.id ? (
                    <View style={[st.chips, { paddingTop: 6 }]}>
                      {CATEGORIES.map((c) => (
                        <Pressable key={c} onPress={() => { update((s) => moveItem(s, e.id, i.id, c)); setMovingItem(null); }} style={[st.chip, cat === c && st.chipOn]}>
                          <Text style={[st.chipText, cat === c && { color: 'white' }]}>{categoryIcons[c]} {c}</Text>
                        </Pressable>
                      ))}
                      <Pressable accessibilityRole="button" onPress={() => { update((s) => removeBoughtItem(s, e.id, i.id)); setMovingItem(null); }} style={st.chip}>
                        <Text style={[st.chipText, { color: colours.danger }]}>Remove item</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
            <Pressable onPress={() => setShowWhole(!showWhole)}>
              <Text style={st.link}>{showWhole ? 'Close' : `Move the whole purchase to… (now ${category ?? 'Other'})`}</Text>
            </Pressable>
            {showWhole ? (
              <>
                <Muted>Moves everything except items you moved yourself, when you save. Next time this shop goes there too.</Muted>
                <View style={st.chips}>
                  {CATEGORIES.map((c) => (
                    <Pressable key={c} onPress={() => setCategory(c)} style={[st.chip, category === c && st.chipOn]}>
                      <Text style={[st.chipText, category === c && { color: 'white' }]}>{categoryIcons[c]} {c}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </Card>
        );
      })() : null}
      <AddBought e={e} />
      {error ? <Text style={{ color: colours.danger }}>{error}</Text> : null}
      <Button title="Save changes" onPress={save} />
      {confirmDelete ? (
        <Card style={{ gap: 8, borderColor: colours.danger }}>
          <Title>Delete this purchase?</Title>
          <Muted>It comes off your spending and can’t be brought back.</Muted>
          <Button title="Yes, delete it" onPress={() => { update((s) => deleteExpense(s, e.id)); void deletePhotos(e.id); router.back(); }} />
          <Button title="Keep it" kind="plain" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={{ alignItems: 'center', padding: 10 }}>
          <Text style={{ color: colours.danger, fontSize: 16, fontWeight: '600' }}>Delete purchase</Text>
        </Pressable>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  itemBlock: { paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  link: { color: colours.accent, fontWeight: '600', fontSize: 14, paddingTop: 4 },
  split: { fontSize: 15, fontWeight: '700', color: colours.text },
  workRow: { flexDirection: 'row', gap: 6, paddingTop: 6 },
  wm: { paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colours.line },
  wmWork: { backgroundColor: '#257de0', borderColor: '#257de0' },
  wmMine: { backgroundColor: colours.muted, borderColor: colours.muted },
  wmText: { fontSize: 13, fontWeight: '600', color: colours.text },
  itemText: { fontSize: 15, color: colours.text, flexShrink: 1 },
});
