import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activeTrip, openClaims } from '@/domain/work';
import { WORK_BLUE } from '@/components/SideSwitch';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

/** On the Add screen: where this purchase goes. From a claim it's fixed to that claim; otherwise the side you're on, with a switch. */
export function SideNote({ claim }: { claim: string | null }) {
  const state = useAppState();
  const now = new Date();
  const onClaim = claim ? state.trips.find((t) => t.id === claim) : null;
  if (onClaim) {
    return (
      <View style={[st.box, st.work]}>
        <Text style={st.text}>💼 Adding to {onClaim.name}</Text>
      </View>
    );
  }
  const work = state.view === 'work';
  const trip = activeTrip(state, now);
  const anyOpen = openClaims(state, now).length > 0;
  return (
    <View style={[st.box, work ? st.work : st.personal]}>
      <Text style={st.text}>
        {work ? `💼 Adding to Work · ${trip ? trip.name : 'Other work spending'}` : `👤 Adding to Personal${anyOpen ? ' · not on a claim' : ''}`}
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
