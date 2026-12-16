import { SharingSwitch } from '@/components/SharingSwitch';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { UK_CITIES } from '@/domain/sharing';
import { StudentType } from '@/domain/types';
import { Button, Card, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { update, useAppState } from '@/state/store';

const WHO: { value: StudentType; title: string; detail: string }[] = [
  { value: 'international', title: 'International student', detail: 'New to the UK, or still finding your feet' },
  { value: 'uk', title: 'UK student', detail: 'Studying here, from the UK' },
  { value: 'notStudent', title: 'Not a student', detail: 'You’re very welcome too' },
];

export default function Onboarding() {
  const { profile } = useAppState();
  const [who, setWho] = useState<StudentType | null>(profile.studentType);
  const [city, setCity] = useState(profile.city);
  const [share, setShare] = useState(profile.shareTotals);

  function start() {
    update((s) => ({ ...s, profile: { ...s.profile, studentType: who, city, shareTotals: share, onboardedAt: new Date().toISOString() } }));
    router.replace('/');
  }

  return (
    <Screen>
      <View style={st.hero}>
        <Text style={st.heroTitle}>Know where your money goes</Text>
        <Muted>Set a monthly limit, see what you spend on, make your grocery list in one tap, and learn what things cost here from students who’ve been through it.</Muted>
      </View>
      {Platform.OS === 'web' ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/move')}>
          <Text style={{ color: colours.accent, fontWeight: '600', fontSize: 15 }}>Used the app at the old address? Bring your spending ›</Text>
        </Pressable>
      ) : null}

      <Label>Which fits you best?</Label>
      {WHO.map((w) => (
        <Pressable key={w.value} accessibilityRole="radio" accessibilityState={{ selected: who === w.value }} onPress={() => setWho(w.value)}>
          <Card style={who === w.value ? st.selected : undefined}>
            <Title>{w.title}</Title>
            <Muted>{w.detail}</Muted>
          </Card>
        </Pressable>
      ))}

      <Label>Where do you live?</Label>
      <View style={st.chips}>
        {UK_CITIES.map((c) => (
          <Pressable key={c} accessibilityRole="radio" accessibilityState={{ selected: city === c }} onPress={() => setCity(c)} style={[st.chip, city === c && st.chipOn]}>
            <Text style={[st.chipText, city === c && { color: 'white' }]}>{c}</Text>
          </Pressable>
        ))}
      </View>

      <Label>Prices and averages</Label>
      <SharingSwitch value={share} onChange={setShare} city={city} />

      <Button title="Get started" onPress={start} disabled={!who} />
      {!who ? <Muted>Pick the option that fits you best to continue.</Muted> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { gap: 8, paddingVertical: 12 },
  heroTitle: { fontSize: 28, fontWeight: '700', color: colours.text, lineHeight: 32 },
  selected: { borderColor: colours.accent, borderWidth: 2, backgroundColor: colours.accentSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colours.line, backgroundColor: colours.card },
  chipOn: { backgroundColor: colours.accent, borderColor: colours.accent },
  chipText: { color: colours.text, fontSize: 14 },
});
