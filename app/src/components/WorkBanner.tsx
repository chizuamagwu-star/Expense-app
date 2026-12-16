import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { format, money } from '@/domain/money';
import { unpaidClaims } from '@/domain/work';
import { Card, Muted, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { useAppState } from '@/state/store';

/** On the Personal side: claims sent two weeks ago or more and still not paid back. */
export function WorkBanner() {
  const state = useAppState();
  const unpaid = unpaidClaims(state, new Date());
  if (!unpaid.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {unpaid.map((c) => (
        <Pressable key={c.key} accessibilityRole="button" onPress={() => router.push({ pathname: '/claim/[key]', params: { key: c.key } })}>
          <Card style={st.unpaid}>
            <Title>Your {c.name} claim ({format(money(c.totalPence))}) hasn’t been paid back yet</Title>
            <Muted>Sent 2 weeks ago or more. Tap to mark it paid, or send it again.</Muted>
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

const st = StyleSheet.create({ unpaid: { borderColor: colours.warn, gap: 2 } });
