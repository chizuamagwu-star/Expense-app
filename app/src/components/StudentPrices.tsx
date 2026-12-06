import { Pressable, StyleSheet, Text, View } from 'react-native';
import { format, money } from '@/domain/money';
import { Muted } from '@/components/ui';
import { colours } from '@/components/theme';
import { useSharedPriceSearch } from '@/services/community';

/**
 * Other students' prices for an item, by shop, cheapest first. Tap a shop to use its price.
 * Only shows a shop once 3+ students shared a price there in the last 30 days.
 */
export function StudentPrices({ text, onPick, picked }: { text: string; onPick: (pence: number, shop: string, name: string) => void; picked?: string | null }) {
  const found = useSharedPriceSearch(text);
  if (found.status === 'loading') return <Muted>Looking up student prices…</Muted>;
  if (found.status === 'offline') return <Muted>Couldn’t reach student prices just now. Type a price instead.</Muted>;
  if (!found.data.length) return <Muted>No student prices for this yet, type one in. Snapping your receipts helps everyone.</Muted>;
  return (
    <View style={{ gap: 10 }}>
      {found.data.slice(0, 3).map((p) => (
        <View key={p.itemKey} style={{ gap: 6 }}>
          <Text style={st.product}>{p.itemName}</Text>
          <View style={st.shops}>
            {p.shops.map((s) => {
              const on = picked === `${p.itemKey}|${s.chain}`;
              return (
                <Pressable key={s.chain} accessibilityRole="button" accessibilityLabel={`Use ${format(money(s.usualPence))} at ${s.chain}`}
                  onPress={() => onPick(s.usualPence, s.chain, p.itemName)} style={[st.shop, on && st.shopOn]}>
                  <Text style={[st.shopText, on && { color: 'white' }]}>{s.chain} {format(money(s.usualPence))}</Text>
                </Pressable>
              );
            })}
          </View>
          <Muted>From {Math.min(...p.shops.map((s) => s.reports))}+ students per shop in the last 30 days. Prices may have changed.</Muted>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  product: { fontSize: 15, fontWeight: '600', color: colours.text },
  shops: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  shop: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colours.accent, backgroundColor: colours.card },
  shopOn: { backgroundColor: colours.accent },
  shopText: { fontSize: 14, color: colours.accent, fontWeight: '600' },
});
