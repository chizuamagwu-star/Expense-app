import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { backupSummary, readMove } from '@/domain/move';
import { Button, Card, Muted, Screen, Title } from '@/components/ui';
import { backupFiles, pickBackup, saveBackup } from '@/services/backup';
import { putAllPhotos } from '@/services/photos';
import { replaceSaved, useAppState } from '@/state/store';

type Incoming = NonNullable<ReturnType<typeof readMove>>;
const when = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Back up my claims: save everything (claims, receipts, photos, approvals) to a file, or bring it back from one. */
export default function BackupScreen() {
  const state = useAppState();
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [step, setStep] = useState<'start' | 'saved' | 'bad' | 'restored'>('start');

  async function choose() {
    const data = readMove(await pickBackup());
    if (!data) { setStep('bad'); return; }
    setIncoming(data);
  }
  async function restore(data: Incoming) {
    await putAllPhotos(data.photos);
    replaceSaved(data.raw);
    setIncoming(null);
    setStep('restored');
  }

  if (!backupFiles) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Back up my claims' }} />
        <Card><Muted>Backups in the phone app come with the app store version. For now, use the website to save a backup file.</Muted></Card>
      </Screen>
    );
  }
  const n = incoming ? backupSummary(incoming.state) : null;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Back up my claims' }} />
      <Card style={{ gap: 8 }}>
        <Title>Save a backup file</Title>
        <Muted>Your claims, receipts and photos are kept only on this phone. A backup file keeps them safe if you lose your phone or clear your browser, and moves them to a new phone.</Muted>
        <Muted>{state.lastBackupAt ? `Last saved ${when(state.lastBackupAt)}.` : 'No backup saved yet.'}</Muted>
        <Button title="Save a backup file" onPress={async () => { await saveBackup(); setStep('saved'); }} />
        {step === 'saved' ? <Muted>Saved ✓ Keep it somewhere private, such as iCloud Drive or Google Drive. It includes your bank details if you added them for claim forms.</Muted> : null}
      </Card>

      <Card style={{ gap: 8 }}>
        <Title>Restore from a backup file</Title>
        {incoming && n ? (
          <>
            <Muted>This backup is from {when(incoming.state.lastBackupAt ?? new Date().toISOString())}: {n.purchases} {n.purchases === 1 ? 'purchase' : 'purchases'}, {n.claims} {n.claims === 1 ? 'claim' : 'claims'}{n.approvals ? `, ${n.approvals} approvals you handled` : ''}.</Muted>
            <Muted>It replaces what’s on this phone now. What’s here now is kept as a copy on this device.</Muted>
            <Button title="Yes, restore it" onPress={() => restore(incoming)} />
            <Button title="Cancel" kind="plain" onPress={() => setIncoming(null)} />
          </>
        ) : step === 'restored' ? (
          <>
            <Muted>Restored ✓ Your claims and receipts are back.</Muted>
            <Button title="Open my claims" onPress={() => router.replace('/?side=work')} />
          </>
        ) : (
          <>
            <Muted>Choose a backup file you saved before.</Muted>
            {step === 'bad' ? <Muted>That file isn’t a backup from this app. Choose the file named “Expense app backup” and a date.</Muted> : null}
            <Button title="Choose a backup file" kind="plain" onPress={choose} />
          </>
        )}
      </Card>
      <Muted>The file is made and read on this phone. Nothing is uploaded.</Muted>
    </Screen>
  );
}
