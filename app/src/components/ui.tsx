import { ComponentRef, ReactNode, Ref } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { colours } from './theme';

export function Screen({ children, scrollRef }: { children: ReactNode; scrollRef?: Ref<ComponentRef<typeof ScrollView>> }) {
  return <ScrollView ref={scrollRef} style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Title({ children }: { children: ReactNode }) { return <Text style={s.title}>{children}</Text>; }
export function Label({ children }: { children: ReactNode }) { return <Text style={s.label}>{children}</Text>; }
export function Muted({ children }: { children: ReactNode }) { return <Text style={s.muted}>{children}</Text>; }

export function Button({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'plain'; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [kind === 'primary' ? s.primary : s.plain, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={kind === 'primary' ? s.primaryText : s.plainText}>{title}</Text>
    </Pressable>
  );
}
export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Label>{props.label}</Label>
      <TextInput placeholderTextColor={colours.muted} accessibilityLabel={props.label} {...props} style={[s.input, props.style]} />
    </View>
  );
}
export function Bar({ fraction, colour }: { fraction: number; colour: string }) {
  return (
    <View style={s.barTrack}>
      <View style={[s.barFill, { width: `${Math.min(Math.max(fraction, 0), 1) * 100}%`, backgroundColor: colour }]} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.bg },
  content: { padding: 16, gap: 12, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colours.card, borderRadius: 14, padding: 16, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colours.line },
  title: { fontSize: 17, fontWeight: '600', color: colours.text },
  label: { fontSize: 13, fontWeight: '600', color: colours.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  muted: { fontSize: 14, color: colours.muted },
  primary: { backgroundColor: colours.accent, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryText: { color: 'white', fontSize: 16, fontWeight: '600' },
  plain: { paddingVertical: 10, alignItems: 'center' },
  plainText: { color: colours.accent, fontSize: 16, fontWeight: '600' },
  input: { backgroundColor: colours.card, borderWidth: 1, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: colours.text },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: colours.line, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
});
