import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { estimateList, groceryHistory, groceryLines, priceInfo, putBack, removedItems, removeFromList, sectionOfName, setQuantity, shopsIn, togglePin } from '@/domain/autoList';
import { addItem, listFor, staples, toggleGrocery } from '@/domain/grocery';
import { format, money } from '@/domain/money';
import { dayTitle, Month, monthOf, monthTitle, nextMonth, previousMonth, compareMonths } from '@/domain/month';
import { GroceryItem } from '@/domain/types';
import { Card, Field, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

type Tab = 'list' | 'history';

export default function GroceriesScreen() {
  const [tab, setTab] = useState<Tab>('list');
  return (
    <Screen>
      <View style={st.tabs}>
        {([['list', 'View this month’s list'], ['history', 'What I’ve bought']] as const).map(([t, label]) => (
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
  const [text, setText] = useState('');
  const left = items.filter((i) => !i.isTicked).length;
  const food = items.filter((i) => sectionOfName(i.name) === 'food');
  const household = items.filter((i) => sectionOfName(i.name) === 'household');

  function add() {
    if (!text.trim()) return;
    update((s) => addItem(s, text, 'manual', month, new Date()));
    setText('');
  }

  return (
    <>
      <Card>
        <Muted>{monthTitle(month)}</Muted>
        <Text style={st.big}>{items.length === 0 ? 'No list yet' : left === 0 ? 'All bought' : `${left} to buy`}</Text>
        {items.length === 0 ? (
          <Muted>Snap a grocery receipt and your list builds itself from what you buy.</Muted>
        ) : estimate.pence > 0 ? (
          <Muted>About {format(money(estimate.pence))} for what’s left{estimate.unpriced ? `, plus ${estimate.unpriced} ${estimate.unpriced === 1 ? 'item' : 'items'} without a price yet` : ''}.</Muted>
        ) : null}
      </Card>

      <Field label="Add something" placeholder="e.g. 2 oat milk" value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" />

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
      {items.length ? <Muted>📌 Pin something to keep it on every month’s list. Your list learns from your receipts: things you buy most weeks stay on, one-off buys drop off.</Muted> : null}
    </>
  );
}

function ListCard({ title, items, lines, pinned }: { title: string; items: GroceryItem[]; lines: ReturnType<typeof groceryLines>; pinned: Set<string> }) {
  return (
    <>
      <Label>{title}</Label>
      <Card style={{ gap: 0, paddingVertical: 2 }}>
        {items.map((i, n) => {
          const p = priceInfo(lines, i.normalisedName);
          const isPinned = pinned.has(i.normalisedName);
          return (
            <View key={i.id} style={[st.item, n > 0 && st.line]}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: i.isTicked }} onPress={() => update((s) => toggleGrocery(s, i.id))} style={st.tick}>
                <Text style={st.tickText}>{i.isTicked ? '☑︎' : '☐'}</Text>
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={[st.name, i.isTicked && st.done]}>{i.name}</Text>
                {p ? (
                  <Muted>
                    Usually {format(money(p.usualPence))}
                    {p.cheapestShop && p.cheapestPence < p.usualPence ? ` · cheapest ${format(money(p.cheapestPence))} at ${p.cheapestShop}` : ''}
                  </Muted>
                ) : null}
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
          );
        })}
      </Card>
    </>
  );
}

function History() {
  const state = useAppState();
  const lines = useMemo(() => groceryLines(state.expenses), [state.expenses]);
  const now = monthOf(new Date());
  const [month, setMonth] = useState<Month | null>(null);
  const [text, setText] = useState('');
  const [shop, setShop] = useState<string | null>(null);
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
          {shown.slice(0, 200).map((l, n) => (
            <View key={`${l.expenseId}-${n}`} style={[st.row, n > 0 && st.line]}>
              <View style={{ flex: 1 }}>
                <Text style={st.name}>{l.quantity > 1 ? `${l.quantity} × ` : ''}{l.name}</Text>
                <Muted>{[l.shop, dayTitle(new Date(`${l.day}T12:00:00`))].filter(Boolean).join(' · ')}</Muted>
              </View>
              <Text style={st.name}>{format(money(l.pricePence))}</Text>
            </View>
          ))}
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
  link: { color: colours.accent, fontWeight: '600', fontSize: 15 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { fontSize: 28, color: colours.accent, paddingHorizontal: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
});
