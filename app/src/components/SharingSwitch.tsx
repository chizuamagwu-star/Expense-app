import { router } from 'expo-router';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Card, Muted, Title } from './ui';
import { colours } from './theme';

export const SHARING_TITLE = 'Compare and save with other students';

/** The one sharing switch, used in onboarding and on the Limit tab. */
export function SharingSwitch({ value, onChange, city }: { value: boolean; onChange: (v: boolean) => void; city: string }) {
  const where = city && city !== 'Other' ? city : 'your city';
  return (
    <Card>
      <View style={st.row}>
        <View style={{ flex: 1 }}><Title>{SHARING_TITLE}</Title></View>
        <Switch value={value} onValueChange={onChange} trackColor={{ true: colours.accent }} accessibilityLabel={SHARING_TITLE} />
      </View>
      <Muted>
        See how your spending compares with students in {where}, and find cheaper prices, using everyone’s anonymous totals, including yours. No names, rounded amounts.
      </Muted>
      <Pressable accessibilityRole="link" onPress={() => router.push('/shared')}>
        <Text style={st.link}>See exactly what’s shared</Text>
      </Pressable>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  link: { color: colours.accent, fontWeight: '600', fontSize: 15 },
});
