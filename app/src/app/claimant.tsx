import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Claimant } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Screen } from '@/components/ui';
import { colours } from '@/components/theme';
import { DobPicker } from '@/components/DobPicker';
import { update, useAppState } from '@/state/store';
import { checkTeam } from '@/services/approvals';

/** Your details for claim forms. Asked once; the student/visitor part only if that's you. */
export default function ClaimantScreen() {
  const { profile } = useAppState();
  const [c, setC] = useState<Claimant>({ fullName: profile.claimant?.fullName ?? profile.name ?? '', ...profile.claimant });
  const set = (k: keyof Claimant) => (v: string) => setC({ ...c, [k]: v });
  const code = (c.teamCode ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const [team, setTeam] = useState<{ code: string; name: string | null } | null>(c.teamCode && c.teamName ? { code, name: c.teamName } : null);
  // Look the code up as soon as it's 6 characters, and show the team's name so you know it's right.
  useEffect(() => {
    if (code.length !== 6 || team?.code === code) return;
    let live = true;
    checkTeam(code).then((r) => { if (live) setTeam({ code, name: r.name }); }, () => { if (live) setTeam({ code, name: null }); });
    return () => { live = false; };
  }, [code, team?.code]);
  const teamName = team?.code === code ? team.name : null;
  function save() {
    const tidy = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as Claimant;
    tidy.teamCode = code.length === 6 && teamName ? code : undefined;
    tidy.teamName = tidy.teamCode ? teamName ?? undefined : undefined;
    update((s) => ({ ...s, profile: { ...s.profile, claimant: tidy, name: tidy.fullName || s.profile.name } }));
    router.back();
  }
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Your details for claims' }} />
      <Muted>These go on the forms you make, so you don’t type them each time. They stay on this phone.</Muted>
      <Field label="Title and full name" placeholder="e.g. Ms Chizu Amagwu" value={c.fullName ?? ''} onChangeText={set('fullName')} autoComplete="name" />
      <Field label="Staff or student number (CID)" placeholder="Optional" value={c.staffId ?? ''} onChangeText={set('staffId')} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.t}>I’m a student, casual staff or a visitor</Text>
          <Muted>Not on the payroll, so the form asks for your bank details and address to pay you.</Muted>
        </View>
        <Switch value={!!c.studentOrVisitor} onValueChange={(v) => setC({ ...c, studentOrVisitor: v })} accessibilityLabel="I’m a student, casual staff or a visitor" />
      </Card>
      {c.studentOrVisitor ? (
        <>
          <Muted>Forms ask people who aren’t on the payroll for these, so finance can set you up and pay you by bank transfer. Fill in only what your school or company asks for.</Muted>
          <DobPicker value={c.dateOfBirth} onChange={set('dateOfBirth')} />
          <Field label="Home address" placeholder="House, street, town" value={c.address ?? ''} onChangeText={set('address')} multiline />
          <Field label="Postcode" value={c.postcode ?? ''} onChangeText={set('postcode')} autoCapitalize="characters" />
          <Label>Bank (to be paid back)</Label>
          <Field label="Bank name" value={c.bankName ?? ''} onChangeText={set('bankName')} />
          <Field label="Branch" placeholder="Optional" value={c.bankBranch ?? ''} onChangeText={set('bankBranch')} />
          <Field label="Sort code (or SWIFT)" placeholder="12-34-56" value={c.sortCode ?? ''} onChangeText={set('sortCode')} />
          <Field label="Account number (or IBAN)" value={c.accountNumber ?? ''} onChangeText={set('accountNumber')} keyboardType="number-pad" />
          <Muted>Bank details only go into forms you make on this phone. They’re never sent to the app’s server, even when you send a claim for approval.</Muted>
        </>
      ) : null}
      <Label>Finance team</Label>
      <Field label="Finance team code (if you were given one)" placeholder="e.g. K7P4QX" value={c.teamCode ?? ''} onChangeText={set('teamCode')} autoCapitalize="characters" maxLength={8} />
      {code.length === 6 && team?.code === code ? (
        <Text style={[st.team, { color: teamName ? colours.accent : colours.danger }]}>{teamName ? `✓ ${teamName}. Claims you send for approval also go to their finance view.` : 'No finance team has that code. Check it with them.'}</Text>
      ) : null}
      <Button title="Save" onPress={save} />
      <Text style={st.link} onPress={() => router.push('/finance-setup')}>Work in finance? Set up a finance view ›</Text>
    </Screen>
  );
}

const st = StyleSheet.create({
  t: { fontSize: 15, fontWeight: '600', color: colours.text },
  team: { fontSize: 14, fontWeight: '600' },
  link: { fontSize: 14, fontWeight: '600', color: colours.accent, textAlign: 'center', paddingVertical: 8 },
});
