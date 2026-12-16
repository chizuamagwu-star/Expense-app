import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { birthYears, daysIn, DobParts, MONTHS, readDob, writeDob } from '@/domain/dob';
import { Label } from '@/components/ui';
import { colours } from '@/components/theme';

type Part = 'day' | 'month' | 'year';

/** Three drop-downs: day, month, year. Saves "DD/MM/YYYY" once all three are picked. */
export function DobPicker({ value, onChange }: { value?: string; onChange: (text: string) => void }) {
  const [p, setP] = useState<DobParts>(() => readDob(value));
  const [open, setOpen] = useState<Part | null>(null);
  const [years] = useState(() => birthYears(new Date()));
  const options: Record<Part, { v: number; label: string }[]> = {
    day: Array.from({ length: daysIn(p.month, p.year) }, (_, i) => ({ v: i + 1, label: String(i + 1) })),
    month: MONTHS.map((m, i) => ({ v: i + 1, label: m })),
    year: years.map((y) => ({ v: y, label: String(y) })),
  };
  const shown: Record<Part, string> = {
    day: p.day ? String(Math.min(p.day, daysIn(p.month, p.year))) : 'Day',
    month: p.month ? MONTHS[p.month - 1] : 'Month',
    year: p.year ? String(p.year) : 'Year',
  };
  function pick(part: Part, v: number) {
    const next = { ...p, [part]: v };
    if (next.day) next.day = Math.min(next.day, daysIn(next.month, next.year));
    setP(next);
    setOpen(null);
    onChange(writeDob(next));
  }
  return (
    <View style={{ gap: 6 }}>
      <Label>Date of birth</Label>
      <View style={st.row}>
        {(['day', 'month', 'year'] as Part[]).map((part) => (
          <Pressable key={part} accessibilityRole="button" accessibilityLabel={`Date of birth ${part}: ${shown[part]}`}
            onPress={() => setOpen(part)} style={[st.box, part === 'month' && { flex: 2 }]}>
            <Text style={[st.v, !p[part] && { color: colours.muted }]}>{shown[part]}</Text>
            <Text style={st.v}>▾</Text>
          </Pressable>
        ))}
      </View>
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={st.back} onPress={() => setOpen(null)}>
          <View style={st.sheet}>
            <Text style={st.h}>{open === 'day' ? 'Day' : open === 'month' ? 'Month' : 'Year of birth'}</Text>
            {open ? (
              <FlatList data={options[open]} keyExtractor={(o) => String(o.v)}
                initialScrollIndex={open === 'year' && p.year ? Math.max(0, years.indexOf(p.year) - 3) : undefined}
                getItemLayout={(_, i) => ({ length: 44, offset: 44 * i, index: i })}
                renderItem={({ item }) => (
                  <Pressable accessibilityRole="button" onPress={() => pick(open, item.v)}
                    style={[st.opt, p[open] === item.v && { backgroundColor: colours.accentSoft }]}>
                    <Text style={st.v}>{item.label}</Text>
                  </Pressable>
                )} />
            ) : null}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  box: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colours.card, borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 12, height: 44 },
  v: { fontSize: 15, color: colours.text },
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: colours.card, borderRadius: 14, maxHeight: '70%', paddingVertical: 8, width: '100%', maxWidth: 360, alignSelf: 'center' },
  h: { fontSize: 16, fontWeight: '600', color: colours.text, paddingHorizontal: 16, paddingVertical: 8 },
  opt: { height: 44, justifyContent: 'center', paddingHorizontal: 16 },
});
