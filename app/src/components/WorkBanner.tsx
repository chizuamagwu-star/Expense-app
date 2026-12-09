import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { format, money } from '@/domain/money';
import { activeTrip, claimsList, unpaidClaims } from '@/domain/work';
import { Card, Muted, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { useAppState } from '@/state/store';

/** On the Spending tab: the trip you're on, claims not yet paid back, or a way in to work trips. */
export function WorkBanner() {
  const state = useAppState();
  const now = new Date();
  const trip = activeTrip(state, now);
  const unpaid = unpaidClaims(state, now);
  const tripClaim = trip ? claimsList(state, now).find((c) => c.key === `trip:${trip.id}`) : null;
  return (
    <View style={{ gap: 10 }}>
      {trip ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: `trip:${trip.id}` } })}>
          <Card style={st.trip}>
            <Text style={st.tripText}>🧳 On work trip: {trip.name} · {format(money(tripClaim?.totalPence ?? 0))} so far</Text>
            <Muted>Everything you add counts as work. Tap to see it or end the trip.</Muted>
          </Card>
        </Pressable>
      ) : null}
      {unpaid.map((c) => (
        <Pressable key={c.key} accessibilityRole="button" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: c.key } })}>
          <Card style={st.unpaid}>
            <Title>Your {c.name} claim ({format(money(c.totalPence))}) hasn’t been paid back yet</Title>
            <Muted>Sent 2 weeks ago or more. Tap to mark it paid, or send it again.</Muted>
          </Card>
        </Pressable>
      ))}
      {!trip ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/work')} style={st.link}>
          <Text style={st.linkText}>🧳 Work trips and claims ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  trip: { backgroundColor: '#EAF2FB', borderColor: '#257de0', gap: 2 },
  tripText: { fontSize: 16, fontWeight: '700', color: colours.text },
  unpaid: { borderColor: colours.warn, gap: 2 },
  link: { paddingVertical: 2 },
  linkText: { color: colours.accent, fontWeight: '600', fontSize: 15 },
});
