import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { hasSpending, NEW_HOME } from '@/domain/move';
import { restoreState } from '@/domain/types';
import { alreadyMoved, goToNewHome, onOldAddress, savedRaw, saveMovingFile, sendToNewHome } from '@/services/move';
import { Button, Muted, Title } from './ui';
import { colours } from './theme';

const short = NEW_HOME.replace('https://', '');

/** On the old web address: offers to take your spending to the new address, then sends you there. */
export function MoveNotice() {
  const [step, setStep] = useState<'ask' | 'moving' | 'moved' | 'stuck' | 'filed' | 'hidden'>('ask');
  const old = onOldAddress();
  const raw = old ? savedRaw() : null;
  const nothingHere = !raw || !hasSpending(restoreState(raw));
  useEffect(() => { if (old && (nothingHere || alreadyMoved())) goToNewHome(); }, [old, nothingHere]);
  if (!old || nothingHere || alreadyMoved() && step === 'ask' || step === 'hidden') return null;

  async function move() {
    setStep('moving');
    const r = await sendToNewHome();
    setStep(r === 'moved' ? 'moved' : 'stuck');
  }

  return (
    <Modal transparent animationType="fade" visible>
      <View style={st.back}>
        <View style={st.card}>
          {step === 'moved' ? (
            <>
              <Title>Moved ✓</Title>
              <Muted>Your spending, receipts and claims are now at {short}. Use that address from now on.</Muted>
              <Muted>If you added the app to your Home Screen, add the new address too and delete the old icon.</Muted>
              <Button title={`Go to ${short}`} onPress={goToNewHome} />
            </>
          ) : step === 'filed' ? (
            <>
              <Title>Moving file saved</Title>
              <Muted>Open {short}, tap “Bring my spending from a moving file” and choose the file you just saved (my-spending-moving-file.json).</Muted>
              <Button title={`Go to ${short}`} onPress={goToNewHome} />
            </>
          ) : (
            <>
              <Title>The app has a new address</Title>
              <Text style={st.addr}>{short}</Text>
              <Muted>Your spending is kept only on this phone, under this address. Tap below to take it with you. It goes straight from this page to the new one, nothing is uploaded.</Muted>
              {step === 'stuck' ? <Text style={st.warn}>The new page didn’t open or didn’t answer. Try once more, or save a moving file instead.</Text> : null}
              <Button title={step === 'moving' ? 'Moving… keep both pages open' : 'Move my spending'} disabled={step === 'moving'} onPress={move} />
              {step === 'stuck' ? <Button title="Save a moving file" kind="plain" onPress={async () => { await saveMovingFile(); setStep('filed'); }} /> : null}
              <Button title="Not now" kind="plain" onPress={() => setStep('hidden')} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colours.bg, borderRadius: 16, padding: 20, gap: 12, maxWidth: 460, width: '100%', alignSelf: 'center' },
  addr: { fontSize: 20, fontWeight: '700', color: colours.accent },
  warn: { fontSize: 14, color: colours.danger, fontWeight: '600' },
});
