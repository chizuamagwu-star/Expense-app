import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';
import { colours } from '@/components/theme';
import { useAppState } from '@/state/store';

const icon = (glyph: string) => function TabIcon() { return <Text style={{ fontSize: 18 }}>{glyph}</Text>; };

export default function TabsLayout() {
  const { profile } = useAppState();
  if (!profile.onboardedAt) return <Redirect href="/onboarding" />;
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colours.accent, headerTitleStyle: { color: colours.text } }}>
      <Tabs.Screen name="index" options={{ title: 'Spending', tabBarIcon: icon('📊') }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights', tabBarIcon: icon('📈') }} />
      <Tabs.Screen name="groceries" options={{ title: 'Groceries', tabBarIcon: icon('🛒') }} />
      <Tabs.Screen name="limit" options={{ title: 'Limit', tabBarIcon: icon('🎯') }} />
    </Tabs>
  );
}
