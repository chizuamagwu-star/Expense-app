import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Field, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { NEW_HOME } from '@/domain/move';
import { createTeam } from '@/services/approvals';
import { update, useAppState } from '@/state/store';

const siteUrl = () => (Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : NEW_HOME);
const financeUrl = (l: { team: string; t: string }) => `${siteUrl()}/finance/${l.team}?t=${l.t}`;

/** Set up a finance team: a private finance link for finance, and a team code for staff. No account needed. */
export default function FinanceSetupScreen() {
  const { financeLinks = [] } = useAppState();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [made, setMade] = useState<{ team: string; t: string; name: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function go() {
    setBusy(true); setErr('');
    try {
      const r = await createTeam(name.trim());
      const link = { team: r.team, t: r.financeToken, name: r.name, code: r.code };
      update((s) => ({ ...s, financeLinks: [...(s.financeLinks ?? []), link] }));
      setMade(link);
    } catch { setErr('It couldn’t be set up just now. Check you’re online and try again.'); } finally { setBusy(false); }
  }
  const copy = (text: string) => { if (Platform.OS === 'web') void navigator.clipboard?.writeText(text).then(() => setCopied(true)); };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Finance view' }} />
      {made ? (
        <>
          <Card style={{ gap: 8 }}>
            <Title>{made.name} is ready ✓</Title>
            <Text style={st.h}>1. Give staff this team code</Text>
            <Text selectable style={st.code}>{made.code}</Text>
            <Muted>They enter it once, in Your details for claims. From then on, every claim they send for approval also shows on your finance view.</Muted>
            <Text style={st.h}>2. Keep your finance link</Text>
            <Text selectable style={st.link}>{financeUrl(made)}</Text>
            <Muted>Anyone with this link can see your team’s claims, so only share it inside finance. Bookmark it. It’s also saved on this device.</Muted>
            <Button title={copied ? 'Copied ✓' : 'Copy finance link'} kind="plain" onPress={() => copy(financeUrl(made))} />
            <Button title="Open the finance view" onPress={() => router.replace({ pathname: '/finance/[team]', params: { team: made.team, t: made.t } })} />
          </Card>
        </>
      ) : (
        <>
          <Card style={{ gap: 6 }}>
            <Title>See your staff’s claims as they come in</Title>
            <Muted>You get a private finance link, and a short code for staff. Claims they send for approval show up for you with the receipts, who approved them, warnings (duplicates, changes after approval) and a Mark paid button. No accounts or passwords.</Muted>
            <Muted>Claims sent to a finance team are kept on the app’s server (in the EU) for 6 years, which is what HMRC asks for. Staff bank details, addresses and dates of birth are never sent.</Muted>
          </Card>
          <Field label="Team name" placeholder="e.g. Business School finance" value={name} onChangeText={setName} />
          {err ? <Text style={{ color: colours.danger, fontWeight: '600' }}>{err}</Text> : null}
          <Button title={busy ? 'Setting up…' : 'Set up the finance view'} disabled={busy || !name.trim()} onPress={go} />
          {financeLinks.length ? (
            <View style={{ gap: 6 }}>
              <Muted>Finance views on this device</Muted>
              {financeLinks.map((l) => (
                <Card key={l.team} style={{ gap: 2 }}>
                  <Text style={st.h} onPress={() => router.push({ pathname: '/finance/[team]', params: { team: l.team, t: l.t } })}>{l.name} ›</Text>
                  <Muted>Team code {l.code}</Muted>
                </Card>
              ))}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  h: { fontSize: 15, fontWeight: '700', color: colours.text },
  code: { fontSize: 28, fontWeight: '800', letterSpacing: 4, color: colours.accent, paddingVertical: 4 },
  link: { fontSize: 13, color: colours.accent, padding: 10, backgroundColor: '#F1F5F3', borderRadius: 8 },
});
