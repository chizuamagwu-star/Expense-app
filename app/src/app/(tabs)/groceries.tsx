import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, StyleSheet, Text, View } from 'react-native';
import { addListItem, boughtFor, estimateList, groceryHistory, groceryLines, itemPrice, priceInfo, putBack, removedItems, removeFromList, sectionOfName, setPlannedPrice, setQuantity, shopsIn, togglePin } from '@/domain/autoList';
import { listFor, normaliseItemName, staples, toggleGrocery } from '@/domain/grocery';
import { format, money, parseAmountToken } from '@/domain/money';
import { dayTitle, Month, monthOf, monthTitle, nextMonth, previousMonth, compareMonths } from '@/domain/month';
import { GroceryItem } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { StudentPrices } from '@/components/StudentPrices';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

type Tab = 'list' | 'history';

export default function GroceriesScreen() {
  const [tab, setTab] = useState<Tab>('list');
  return (
    <Screen>
      <View style={st.tabs}>
        {([['list', 'Shopping list'], ['history', 'Bought before']] as const).map(([t, label]) => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={[st.tab, tab === t && st.tabOn]}>
            <Text style={[st.tabText, tab === t && { color: 'white' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {tab === 'list' ? <ThisMonth /> : <History />}
    </Screen>
  );
}

function ThisMonth() {
  const state = useAppState();
  const month = monthOf(new Date());
  const items = listFor(state.groceries, month);
  const lines = useMemo(() => groceryLines(state.expenses), [state.expenses]);
  const pinned = new Set(staples(state.groceries).map((s) => s.normalisedName));
  const removed = removedItems(state, month, lines);
  const estimate = estimateList(items, lines);
  const left = items.filter((i) => !i.isTicked).length;
  const food = items.filter((i) => sectionOfName(i.name) === 'food');
  const household = items.filter((i) => sectionOfName(i.name) === 'household');

  return (
    <>
      <Card>
        <Muted>{monthTitle(month)}</Muted>
        {items.length === 0 ? (
          <>
            <Text style={st.big}>No list yet</Text>
            <Muted>Snap a grocery receipt and your list builds itself from what you buy.</Muted>
          </>
        ) : (
          <>
            <View style={st.summary}>
              <Text style={st.big}>{left === 0 ? 'All bought' : `${left} to buy`}</Text>
              {left ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Muted>Estimated budget</Muted>
                  <Text style={st.big}>{format(money(estimate.pence))}</Text>
                </View>
              ) : null}
            </View>
            {left ? (
              <Muted>
                Based on what you paid last time. Prices may have changed.
                {estimate.unpriced ? ` ${estimate.unpriced} ${estimate.unpriced === 1 ? 'item' : 'items'} not included.` : ''}
              </Muted>
            ) : null}
          </>
        )}
      </Card>

      <AddForm month={month} lines={lines} />

      {food.length ? <ListCard title="Food" items={food} lines={lines} pinned={pinned} /> : null}
      {household.length ? <ListCard title="Toiletries and cleaning" items={household} lines={lines} pinned={pinned} /> : null}

      {removed.length ? (
        <>
          <Label>Taken off this month</Label>
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {removed.map(({ key, name }, n) => (
              <View key={key} style={[st.row, n > 0 && st.line]}>
                <Text style={[st.name, { flex: 1, color: colours.muted }]}>{name}</Text>
                <Pressable accessibilityLabel={`Put back ${name}`} onPress={() => update((s) => putBack(s, month, key))}><Text style={st.link}>Put back</Text></Pressable>
              </View>
            ))}
          </Card>
        </>
      ) : null}
      {items.length ? <Muted>📌 Pin something to keep it on every month’s list. Your list learns from your receipts: anything you bought last month comes back, and receipts you snap this month tick things off.</Muted> : null}
    </>
  );
}

function AddForm({ month, lines }: { month: ReturnType<typeof monthOf>; lines: ReturnType<typeof groceryLines> }) {
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState('');
  const [shop, setShop] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const mine = name.trim() ? priceInfo(lines, normaliseItemName(name)) : null;
  const pence = price.trim() ? parseAmountToken(price.trim().startsWith('£') ? price.trim() : `£${price.trim()}`) : null;

  function add() {
    if (!name.trim()) return;
    update((s) => addListItem(s, { name, quantity: qty, pence: pence ?? null, shop: pence ? shop : null }, month, new Date()));
    setName(''); setQty(1); setPrice(''); setShop(null); setPicked(null); setAsking(null);
  }

  return (
    <Card style={{ gap: 10 }}>
      <Title>Add something</Title>
      <TextInput placeholder="Item, e.g. oat milk 1L" placeholderTextColor={colours.muted} value={name} style={st.input}
        onChangeText={(t) => { setName(t); setAsking(null); }} returnKeyType="done" onSubmitEditing={add} />
      <View style={st.formRow}>
        <View style={st.qty}>
          <Pressable accessibilityLabel="Fewer" onPress={() => setQty(Math.max(1, qty - 1))}><Text style={st.qtyBtn}>−</Text></Pressable>
          <Text style={st.qtyText}>×{qty}</Text>
          <Pressable accessibilityLabel="More" onPress={() => setQty(Math.min(99, qty + 1))}><Text style={st.qtyBtn}>+</Text></Pressable>
        </View>
        <TextInput placeholder={mine ? `£${(mine.usualPence / 100).toFixed(2)} (last time)` : 'Price for one (optional)'} placeholderTextColor={colours.muted}
          keyboardType="decimal-pad" value={price} onChangeText={(t) => { setPrice(t); setShop(null); setPicked(null); }} style={[st.input, { flex: 1 }]} />
      </View>
      {shop && pence ? <Muted>Planned at {shop}</Muted> : null}
      {mine && !price ? <Muted>You usually pay {format(money(mine.usualPence))}{mine.cheapestShop ? `, cheapest at ${mine.cheapestShop}` : ''}. Leave the price empty to use it.</Muted> : null}
      {name.trim() && !price && asking !== name ? (
        <Pressable onPress={() => setAsking(name)}><Text style={st.link}>Don’t know the price? Get it from other students</Text></Pressable>
      ) : null}
      {asking && asking === name ? (
        <StudentPrices text={asking} picked={picked} onPick={(p, chain) => { setPrice((p / 100).toFixed(2)); setShop(chain); setPicked(chain); setAsking(null); }} />
      ) : null}
      <Button title="Add to list" onPress={add} disabled={!name.trim()} />
    </Card>
  );
}

function ListCard({ title, items, lines, pinned }: { title: string; items: GroceryItem[]; lines: ReturnType<typeof groceryLines>; pinned: Set<string> }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Label>{title}</Label>
      <Card style={{ gap: 0, paddingVertical: 2 }}>
        {items.map((i, n) => {
          const p = priceInfo(lines, i.normalisedName);
          const price = itemPrice(i, lines);
          const isPinned = pinned.has(i.normalisedName);
          return (
            <View key={i.id} style={n > 0 && st.line}>
            <View style={st.item}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: i.isTicked }} onPress={() => update((s) => toggleGrocery(s, i.id))} style={st.tick}>
                <Text style={st.tickText}>{i.isTicked ? '☑︎' : '☐'}</Text>
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={[st.name, i.isTicked && st.done]}>{i.name}</Text>
                {(() => {
                  const bought = Math.min(boughtFor(i, lines), i.quantity);
                  const often = i.rhythm === 'weekly' ? 'Every week' : i.rhythm === 'fewTimes' ? 'A few times a month' : i.rhythm === 'monthly' ? 'Once a month' : null;
                  const progress = bought && !i.isTicked ? `${bought} of ${i.quantity} bought, ${i.quantity - bought} to go` : i.isTicked && i.autoTicked ? 'Bought (from your receipts)' : null;
                  return often || progress ? <Text style={st.progress}>{[often, progress].filter(Boolean).join(' · ')}</Text> : null;
                })()}
                {price?.from === 'planned' ? (
                  <Muted>{format(money(price.pence))}{price.shop ? ` at ${price.shop}` : ''} (your pick)</Muted>
                ) : p ? (
                  <Muted>
                    Usually {format(money(p.usualPence))}
                    {p.cheapestShop && p.cheapestPence < p.usualPence ? ` · cheapest ${format(money(p.cheapestPence))} at ${p.cheapestShop}` : ''}
                  </Muted>
                ) : <Muted>No price yet</Muted>}
                <Pressable accessibilityLabel={`Compare shops for ${i.name}`} onPress={() => setOpen(open === i.id ? null : i.id)}>
                  <Text style={st.smallLink}>{open === i.id ? 'Close' : price ? 'Compare shops' : 'Add a price'}</Text>
                </Pressable>
              </View>
              <View style={st.qty}>
                <Pressable accessibilityLabel={`Fewer ${i.name}`} onPress={() => update((s) => setQuantity(s, i.id, i.quantity - 1))}><Text style={st.qtyBtn}>−</Text></Pressable>
                <Text style={st.qtyText}>×{i.quantity}</Text>
                <Pressable accessibilityLabel={`More ${i.name}`} onPress={() => update((s) => setQuantity(s, i.id, i.quantity + 1))}><Text style={st.qtyBtn}>+</Text></Pressable>
              </View>
              <Pressable accessibilityLabel={isPinned ? `Unpin ${i.name}` : `Pin ${i.name} to every month`} onPress={() => update((s) => togglePin(s, i))}>
                <Text style={[st.pin, !isPinned && { opacity: 0.3 }]}>📌</Text>
              </Pressable>
              <Pressable accessibilityLabel={`Remove ${i.name}`} onPress={() => update((s) => removeFromList(s, i.id))}><Text style={st.remove}>✕</Text></Pressable>
            </View>
            {open === i.id ? <ComparePanel item={i} usual={p?.usualPence ?? null} usualShop={lines.find((l) => l.key === i.normalisedName)?.shop ?? null} onDone={() => setOpen(null)} /> : null}
            </View>
          );
        })}
      </Card>
    </>
  );
}

function ComparePanel({ item, usual, usualShop, onDone }: { item: GroceryItem; usual: number | null; usualShop: string | null; onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const pence = typed.trim() ? parseAmountToken(`£${typed.trim().replace(/^£/, '')}`) : null;
  return (
    <View style={st.panel}>
      {usual ? <Text style={st.name}>You paid {format(money(usual))}{usualShop ? ` at ${usualShop}` : ''} last time.</Text> : null}
      <Label>Other students</Label>
      <StudentPrices text={item.name} picked={item.plannedShop ?? null} onPick={(p, chain) => { update((s) => setPlannedPrice(s, item.id, p, chain)); onDone(); }} />
      <Label>Or type a price for one</Label>
      <View style={st.formRow}>
        <TextInput placeholder="e.g. 1.50" placeholderTextColor={colours.muted} keyboardType="decimal-pad" value={typed} onChangeText={setTyped} style={[st.input, { flex: 1 }]} />
        <Pressable disabled={!pence} onPress={() => { update((s) => setPlannedPrice(s, item.id, pence, null)); onDone(); }}>
          <Text style={[st.link, !pence && { opacity: 0.4 }]}>Use</Text>
        </Pressable>
      </View>
      {item.plannedPence ? (
        <Pressable onPress={() => { update((s) => setPlannedPrice(s, item.id, null, null)); onDone(); }}>
          <Text style={st.smallLink}>{usual ? 'Go back to my usual price' : 'Clear my price'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function History() {
  const state = useAppState();
  const lines = useMemo(() => groceryLines(state.expenses), [state.expenses]);
  const now = monthOf(new Date());
  const [month, setMonth] = useState<Month | null>(null);
  const [text, setText] = useState('');
  const [shop, setShop] = useState<string | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const thisMonth = listFor(state.groceries, now);
  const shown = groceryHistory(lines, { month, text, shop });
  const shops = shopsIn(lines);
  const prices = shown.map((l) => l.unitPence);
  const oneItem = text.trim() && shown.length > 1 && new Set(shown.map((l) => l.key)).size === 1;
  const cheapest = shown.length ? shown.reduce((a, b) => (b.unitPence < a.unitPence ? b : a)) : null;

  if (!lines.length) return <Card><Muted>Snap a grocery receipt and everything you bought shows up here, by day, item and shop.</Muted></Card>;

  return (
    <>
      <Field label="" placeholder="Search an item, e.g. milk" value={text} onChangeText={setText} />
      <View style={st.monthRow}>
        <Pressable onPress={() => setMonth(month ? previousMonth(month) : now)}><Text style={st.arrow}>‹</Text></Pressable>
        <Pressable onPress={() => setMonth(month ? null : now)}><Title>{month ? monthTitle(month) : 'All time'}</Title></Pressable>
        <Pressable disabled={!month} onPress={() => setMonth(month && compareMonths(month, now) < 0 ? nextMonth(month) : null)}>
          <Text style={[st.arrow, !month && { opacity: 0.25 }]}>›</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[null, ...shops].map((s) => (
          <Pressable key={s ?? 'all'} onPress={() => setShop(s)} style={[st.chip, shop === s && st.chipOn]}>
            <Text style={[st.chipText, shop === s && { color: 'white' }]}>{s ?? 'All shops'}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {oneItem && cheapest ? (
        <Card style={{ backgroundColor: colours.accentSoft, borderColor: colours.accentSoft }}>
          <Text style={{ color: colours.accent, fontSize: 15 }}>
            Bought {shown.length} times for {format(money(Math.min(...prices)))} to {format(money(Math.max(...prices)))}. Cheapest at {cheapest.shop ?? 'an unknown shop'}.
          </Text>
        </Card>
      ) : null}
      {shown.length === 0 ? <Muted>Nothing matches that.</Muted> : (
        <Card style={{ gap: 0, paddingVertical: 2 }}>
          {shown.slice(0, 200).map((l, n) => {
            const rowKey = `${l.expenseId}-${n}`;
            const onList = thisMonth.find((g) => g.normalisedName === l.key && !g.isTicked);
            return (
              <View key={rowKey} style={n > 0 && st.line}>
                <Pressable accessibilityRole="button" accessibilityLabel={l.name} onPress={() => { setOpenRow(openRow === rowKey ? null : rowKey); setJustAdded(null); }} style={st.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{l.quantity > 1 ? `${l.quantity} × ` : ''}{l.name}</Text>
                    <Muted>{[l.shop, dayTitle(new Date(`${l.day}T12:00:00`))].filter(Boolean).join(' · ')}</Muted>
                  </View>
                  <Text style={st.name}>{format(money(l.pricePence))}</Text>
                </Pressable>
                {openRow === rowKey ? (
                  <View style={st.rowAction}>
                    {justAdded === rowKey ? (
                      <Text style={st.added}>✓ On your shopping list{onList ? ` (×${onList.quantity})` : ''}</Text>
                    ) : (
                      <Pressable accessibilityRole="button" style={st.addBtn} onPress={() => {
                        update((s) => addListItem(s, { name: l.name, quantity: onList ? onList.quantity + 1 : 1, pence: l.unitPence, shop: l.shop }, now, new Date()));
                        setJustAdded(rowKey);
                      }}>
                        <Text style={st.addBtnText}>{onList ? `Already on your list (×${onList.quantity}). Add one more` : 'Add to shopping list'}</Text>
                      </Pressable>
                    )}
                    {!justAdded ? <Muted>At {format(money(l.unitPence))}{l.shop ? ` from ${l.shop}` : ''}, the price you paid.</Muted> : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      )}
    </>
  );
}

const st = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: colours.accent, alignItems: 'center', backgroundColor: colours.card },
  tabOn: { backgroundColor: colours.accent },
  tabText: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  input: { borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colours.text, backgroundColor: colours.card, minWidth: 0 },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progress: { fontSize: 13, color: colours.accent, fontWeight: '600' },
  smallLink: { color: colours.accent, fontWeight: '600', fontSize: 13, paddingTop: 2 },
  panel: { gap: 8, paddingBottom: 12, paddingLeft: 32 },
  big: { fontSize: 26, fontWeight: '700', color: colours.text },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  tick: { paddingRight: 2 },
  tickText: { fontSize: 22, color: colours.accent },
  name: { fontSize: 16, color: colours.text },
  done: { color: colours.muted, textDecorationLine: 'line-through' },
  qty: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qtyBtn: { fontSize: 20, color: colours.accent, paddingHorizontal: 6, fontWeight: '600' },
  qtyText: { fontSize: 15, color: colours.text, minWidth: 26, textAlign: 'center' },
  pin: { fontSize: 15, padding: 4 },
  remove: { fontSize: 16, color: colours.muted, padding: 4 },
  rowAction: { gap: 6, paddingBottom: 12 },
  addBtn: { alignSelf: 'flex-start', backgroundColor: colours.accent, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  addBtnText: { color: 'white', fontWeight: '600', fontSize: 15 },
  added: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  link: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
});
