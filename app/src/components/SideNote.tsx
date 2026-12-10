import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activeTrip } from '@/domain/work';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** On the Add screen: which side this purchase goes to, with a one-tap switch. */
export function SideNote() {
  const state = useAppState();
  const work = state.view === 'work';
  const trip = activeTrip(state, new Date());
  return (
    <View style={[st.box, work ? st.work : st.personal]}>
      <Text style={st.text}>
        {work ? `💼 Adding to Work${trip ? ` · ${trip.name}` : ' · a one-off work spend'}` : `👤 Adding to Personal${trip ? ' · not on your trip' : ''}`}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => update((s) => ({ ...s, view: work ? 'personal' : 'work' }))} hitSlop={8}>
        <Text style={st.switch}>Switch to {work ? 'Personal' : 'Work'}</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 10, borderRadius: 10, borderWidth: 1 },
  work: { backgroundColor: '#EAF2FB', borderColor: WORK_BLUE },
  personal: { backgroundColor: colours.card, borderColor: colours.line },
  text: { flex: 1, fontSize: 14, fontWeight: '600', color: colours.text },
  switch: { fontSize: 14, fontWeight: '600', color: colours.accent },
});
