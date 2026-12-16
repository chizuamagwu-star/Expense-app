import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { hasSpending, readMove } from '@/domain/move';
import { Button, Card, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { openedByOldHome, pickMovingFile, receiveFromOldHome } from '@/services/move';
import { putAllPhotos } from '@/services/photos';
import { getState, replaceSaved } from '@/state/store';

type Incoming = NonNullable<ReturnType<typeof readMove>>;

/** New web address: takes in your spending from the old address (sent by that page, or from a moving file). */
export default function MoveScreen() {
  const [step, setStep] = useState<'waiting' | 'confirm' | 'done' | 'bad'>(openedByOldHome() ? 'waiting' : 'bad');
  const [incoming, setIncoming] = useState<{ data: Incoming; reply: () => void } | null>(null);

  async function save(data: Incoming, reply: () => void) {
    await putAllPhotos(data.photos);
    replaceSaved(data.raw);
    reply();
    setStep('done');
  }
  function take(p: unknown, reply: () => void) {
    const data = readMove(p);
    if (!data) { setStep('bad'); return; }
    if (hasSpending(getState())) { setIncoming({ data, reply }); setStep('confirm'); return; }
    void save(data, reply);
  }
  useEffect(() => receiveFromOldHome(take), []); // eslint-disable-line react-hooks/exhaustive-deps

  const count = incoming?.data.state.expenses.length ?? 0;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Bring your spending', headerShown: true }} />
      {step === 'waiting' ? <Card><Title>Bringing your spending across…</Title><Muted>Keep the old page open for a moment.</Muted></Card> : null}
      {step === 'confirm' && incoming ? (
        <Card style={{ gap: 8 }}>
          <Title>This address already has spending</Title>
          <Muted>Replace it with what you’re bringing from the old address ({count} {count === 1 ? 'purchase' : 'purchases'})? What’s here now is kept as a backup copy on this device.</Muted>
          <Button title="Yes, use what I’m bringing" onPress={() => save(incoming.data, incoming.reply)} />
          <Button title="Keep what’s here" kind="plain" onPress={() => router.replace('/')} />
        </Card>
      ) : null}
      {step === 'done' ? (
        <Card style={{ gap: 8 }}>
          <Title>All here ✓</Title>
          <Muted>Your spending, receipts and claims are on this address now. If you used the 10pm reminder, turn it on again on the Limit tab.</Muted>
          <Button title="Open the app" onPress={() => router.replace('/')} />
        </Card>
      ) : null}
      {step === 'bad' ? (
        <Card style={{ gap: 8 }}>
          <Title>Bring my spending from a moving file</Title>
          <Muted>On the old address, tap “Move my spending”. If that didn’t work, save a moving file there, then choose it here.</Muted>
          <Button title="Choose the moving file" onPress={async () => take(await pickMovingFile(), () => undefined)} />
          <Text style={{ color: colours.muted, fontSize: 13 }}>The file stays on your phone; nothing is uploaded.</Text>
          <Button title="Back to the app" kind="plain" onPress={() => router.replace('/')} />
        </Card>
      ) : null}
    </Screen>
  );
}
