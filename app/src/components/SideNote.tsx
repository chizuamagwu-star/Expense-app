import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activeTrip, openClaims } from '@/domain/work';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** On the Add screen: which side this purchase goes to (and on Work, which claim), with a one-tap switch. */
export function SideNote() {
  const state = useAppState();
  const now = new Date();
  const work = state.view === 'work';
  const open = openClaims(state, now);
  const current = activeTrip(state, now);
  const pick = (addTo: string) => update((s) => ({ ...s, addTo }));
  return (
    <View style={[st.box, work ? st.work : st.personal]}>
      <View style={st.top}>
        <Text style={st.text}>
          {work ? `💼 Adding to Work${open.length ? '' : ' · Other work spending'}` : `👤 Adding to Personal${open.length ? ' · not on a claim' : ''}`}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => update((s) => ({ ...s, view: work ? 'personal' : 'work' }))} hitSlop={8}>
          <Text style={st.switch}>Switch to {work ? 'Personal' : 'Work'}</Text>
        </Pressable>
      </View>
      {work && open.length ? (
        <>
          <Text style={st.which}>Which claim?</Text>
          <View style={st.chips} accessibilityRole="radiogroup">
            {[...open.map((t) => [t.id, t.name] as const), ['month', 'Other work spending'] as const].map(([id, name]) => {
              const on = id === 'month' ? !current : current?.id === id;
              return (
                <Pressable key={id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => pick(id)} style={[st.chip, on && st.chipOn]}>
                  <Text style={[st.chipText, on && { color: 'white' }]}>{name}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  box: { gap: 8, padding: 10, borderRadius: 10, borderWidth: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  work: { backgroundColor: '#EAF2FB', borderColor: WORK_BLUE },
  personal: { backgroundColor: colours.card, borderColor: colours.line },
  text: { flex: 1, fontSize: 14, fontWeight: '600', color: colours.text },
  switch: { fontSize: 14, fontWeight: '600', color: colours.accent },
  which: { fontSize: 13, color: colours.muted, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: WORK_BLUE, backgroundColor: 'white' },
  chipOn: { backgroundColor: WORK_BLUE },
  chipText: { fontSize: 13, fontWeight: '600', color: WORK_BLUE },
});
