import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** Personal | Work at the top of Spending and Insights. New spending goes to the side that's showing. */
export function SideSwitch() {
  const { view } = useAppState();
  return (
    <View style={st.wrap} accessibilityRole="tablist">
      {([['personal', '👤 Personal'], ['work', '💼 Work']] as const).map(([v, label]) => {
        const on = view === v;
        return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => update((s) => ({ ...s, view: v }))}
            style={[st.opt, on && (v === 'work' ? st.onWork : st.onPersonal)]}>
            <Text style={[st.text, on && { color: 'white' }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const WORK_BLUE = '#257de0';

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', backgroundColor: colours.line, borderRadius: 12, padding: 3, gap: 3 },
  opt: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10 },
  onPersonal: { backgroundColor: colours.accent },
  onWork: { backgroundColor: WORK_BLUE },
  text: { fontSize: 15, fontWeight: '700', color: colours.text },
});
