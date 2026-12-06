import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { colours } from '@/components/theme';
import { syncSharedTotals } from '@/services/sharedServer';

export default function RootLayout() {
  // Share this month's rounded totals (if sharing is on) each time the app opens.
  useEffect(() => { void syncSharedTotals(); }, []);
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
