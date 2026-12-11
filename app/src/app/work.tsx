import { Stack } from 'expo-router';
import { Screen } from '@/components/ui';
import { WorkSpace } from '@/components/WorkSpace';

/** Old link to work trips: the same Work side as on the Spending tab. */
export default function WorkScreen() {
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Work' }} />
      <WorkSpace />
    </Screen>
  );
}
