import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Bar as BarData, gridLines } from '@/domain/insights';
import { format, money } from '@/domain/money';
import { categoryIcons, colourFor, colours } from '@/components/theme';

const pounds = (pence: number) => (pence % 100 === 0 ? `£${pence / 100}` : format(money(pence)));

/** Ring chart: one coloured slice per category, the total in the middle, and a key that names every slice. */
export function SpendingRing({ totalPence, caption, slices, onPick }: {
  totalPence: number; caption: string;
  slices: { category: string; pence: number; share: number }[];
  onPick: (category: string) => void;
}) {
  const size = 200, stroke = 30, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0; // a thin gap between slices
  // Where each slice starts round the ring.
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((t, x) => t + x.share * c, 0));
  return (
    <View style={{ gap: 14 }}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} accessibilityLabel="Where your money went">
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colours.line} strokeWidth={stroke} fill="none" />
          {slices.map((s, i) => {
            const len = Math.max(s.share * c - gap, 0.5);
            const el = (
              <Circle key={s.category} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colourFor(s.category)} strokeWidth={stroke}
                strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-starts[i]} rotation={-90} origin={`${size / 2}, ${size / 2}`}
                onPress={() => onPick(s.category)} />
            );
            return el;
          })}
        </Svg>
        <View style={st.centre} pointerEvents="none">
          <Text style={st.centreTotal}>{format(money(totalPence))}</Text>
          <Text style={st.centreCaption}>{caption}</Text>
        </View>
      </View>
      <View>
        {slices.map((s, n) => (
          <Pressable key={s.category} accessibilityRole="button" accessibilityLabel={`${s.category}, ${Math.round(s.share * 100)}%, ${format(money(s.pence))}`}
            onPress={() => onPick(s.category)} style={[st.keyRow, n > 0 && st.line]}>
            <View style={[st.swatch, { backgroundColor: colourFor(s.category) }]} />
            <Text style={[st.keyName, { flex: 1 }]}>{categoryIcons[s.category] ?? ''} {s.category}</Text>
            <Text style={st.keyPct}>{percent(s.share)}</Text>
            <Text style={[st.keyName, { width: 78, textAlign: 'right' }]}>{format(money(s.pence))} ›</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** "Under 1%" rather than "0%" for small slices. */
const percent = (share: number) => (share > 0 && share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`);

/** Spending over time: a labelled bar for every day, week or month, £ grid lines, tap a bar for its exact amount. */
export function SpendingBars({ bars }: { bars: BarData[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.pence), 0);
  const lines = gridLines(max);
  const top = lines[lines.length - 1] || 1;
  const height = 140;
  const p = picked !== null ? bars[picked] : null;
  const many = bars.length > 8;
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.readout}>{p ? `${p.title}: ${format(money(p.pence))}` : 'Tap a bar to see its amount'}</Text>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ height, width: 40, justifyContent: 'space-between' }}>
          {[...lines].reverse().map((v) => <Text key={v} style={st.axis}>{pounds(v)}</Text>)}
        </View>
        <View style={{ flex: 1, height }}>
          {lines.map((v) => <View key={v} style={[st.grid, { bottom: (v / top) * (height - 8) + 4 }]} />)}
          <View style={[st.bars, { height: height - 8, top: 4 }]}>
            {bars.map((b, i) => (
              <Pressable key={b.from} accessibilityRole="button" accessibilityLabel={`${b.title}: ${format(money(b.pence))}`}
                onPress={() => setPicked(picked === i ? null : i)} style={st.barCol}>
                <View style={[st.barFill, { height: `${(Math.max(b.pence, 0) / top) * 100}%`, opacity: picked === null || picked === i ? 1 : 0.4 }]} />
              </Pressable>
            ))}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', paddingLeft: 40 }}>
        {bars.map((b) => <Text key={b.from} numberOfLines={1} style={[st.barLabel, many && { fontSize: 9 }]}>{b.label}</Text>)}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  centre: { position: 'absolute', alignItems: 'center' },
  centreTotal: { fontSize: 24, fontWeight: '700', color: colours.text },
  centreCaption: { fontSize: 13, color: colours.muted },
  keyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  swatch: { width: 14, height: 14, borderRadius: 4 },
  keyName: { fontSize: 15, color: colours.text },
  keyPct: { fontSize: 15, color: colours.text, fontWeight: '700', width: 44, textAlign: 'right' },
  readout: { fontSize: 14, color: colours.muted, fontWeight: '600' },
  axis: { fontSize: 11, color: colours.muted },
  grid: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colours.line },
  bars: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barFill: { backgroundColor: colours.accent, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barLabel: { flex: 1, textAlign: 'center', fontSize: 11, color: colours.muted },
});
