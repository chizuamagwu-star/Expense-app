import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Claimant } from '@/domain/types';
import { Button, Card, Field, Label, Muted, Screen } from '@/components/ui';
import { colours } from '@/components/theme';
import { DobPicker } from '@/components/DobPicker';
import { update, useAppState } from '@/state/store';

/** Your details for claim forms. Asked once; the student/visitor part only if that's you. */
export default function ClaimantScreen() {
  const { profile } = useAppState();
  const [c, setC] = useState<Claimant>({ fullName: profile.claimant?.fullName ?? profile.name ?? '', ...profile.claimant });
  const set = (k: keyof Claimant) => (v: string) => setC({ ...c, [k]: v });
  function save() {
    const tidy = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as Claimant;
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
      <Button title="Save" onPress={save} />
    </Screen>
  );
}

const st = StyleSheet.create({ t: { fontSize: 15, fontWeight: '600', color: colours.text } });
