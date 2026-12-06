import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colours } from '@/components/theme';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTintColor: colours.accent, headerTitleStyle: { color: colours.text }, contentStyle: { backgroundColor: colours.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="add" options={{ presentation: 'modal', title: 'Add spending' }} />
        <Stack.Screen name="category/[name]" options={{ title: '' }} />
      </Stack>
    </>
  );
}
