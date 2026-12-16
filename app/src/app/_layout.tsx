import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { colours } from '@/components/theme';
import { syncSharedPrices, syncSharedTotals } from '@/services/sharedServer';
import { syncApprovals } from '@/services/approvals';
import { useReminderSync } from '@/components/Reminder';
import { ShopSheetProvider } from '@/components/ShopSheet';
import { MoveNotice } from '@/components/MoveNotice';

export default function RootLayout() {
  // Share rounded monthly totals and recent item prices (if sharing is on) each time the app opens.
  useEffect(() => { void syncSharedTotals().then(() => syncSharedPrices()); }, []);
  // Keep approval answers on this phone before the server deletes them.
  useEffect(() => { void syncApprovals(); }, []);
  useReminderSync();
  return (
    <ShopSheetProvider>
      <StatusBar style="dark" />
      <MoveNotice />
      <Stack screenOptions={{ headerTintColor: colours.accent, headerTitleStyle: { color: colours.text }, contentStyle: { backgroundColor: colours.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="add" options={{ presentation: 'modal', title: 'Add spending' }} />
        <Stack.Screen name="category/[name]" options={{ title: '' }} />
        <Stack.Screen name="shared" options={{ presentation: 'modal', title: 'What’s shared' }} />
        <Stack.Screen name="all-spending" options={{ title: 'All spending' }} />
        <Stack.Screen name="expense/[id]" options={{ title: 'Purchase' }} />
        <Stack.Screen name="bills" options={{ title: 'Regular bills' }} />
        <Stack.Screen name="insights/category" options={{ title: '' }} />
        <Stack.Screen name="insights/shop" options={{ title: '' }} />
        <Stack.Screen name="work" options={{ title: 'Work claims' }} />
        <Stack.Screen name="claim/[key]" options={{ title: 'Claim' }} />
        <Stack.Screen name="approvals-handled" options={{ title: 'Approvals I’ve handled' }} />
        <Stack.Screen name="backup" options={{ title: 'Back up my claims' }} />
        <Stack.Screen name="mileage" options={{ presentation: 'modal', title: 'I drove' }} />
        <Stack.Screen name="claimant" options={{ title: 'Your details for claims' }} />
        <Stack.Screen name="send-approval" options={{ presentation: 'modal', title: 'Send for approval' }} />
        <Stack.Screen name="approve/[id]" options={{ title: 'Expense claim to approve' }} />
        <Stack.Screen name="move" options={{ title: 'Bring your spending' }} />
        <Stack.Screen name="claim-form" options={{ title: 'Their claim form' }} />
        <Stack.Screen name="finance-setup" options={{ title: 'Finance view' }} />
        <Stack.Screen name="finance/[team]" options={{ title: 'Finance' }} />
      </Stack>
    </ShopSheetProvider>
  );
}
