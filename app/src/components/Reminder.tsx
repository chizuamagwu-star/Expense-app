import { Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { checkInDue } from '@/domain/checkIn';
import { Card, Muted, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { clearBadge, needsHomeScreen, onNotificationTap, ReminderResult, syncReminders, turnOffReminder, turnOnReminder } from '@/services/reminders';
import { getState, update, useAppState } from '@/state/store';

const reasons: Record<Exclude<ReminderResult, { ok: true }>['reason'], string> = {
  addToHomeScreen: 'On iPhone, add this website to your Home Screen first: tap Share, then “Add to Home Screen”. Open it from there and turn this on.',
  denied: 'Notifications are blocked for this app. You can allow them in your phone’s Settings.',
  unsupported: 'This browser can’t show notifications. The question will still be waiting in the app.',
  failed: 'Couldn’t turn it on just now. Try again in a moment.',
};

async function setReminder(on: boolean): Promise<string | null> {
  if (!on) {
    update((s) => ({ ...s, reminderOn: false }));
    await turnOffReminder();
    return null;
  }
  const r = await turnOnReminder(getState());
  if (!r.ok) return reasons[r.reason];
  update((s) => ({ ...s, reminderOn: true }));
  return null;
}

/** Keeps phone reminders in step and clears the app-icon badge once the question is answered. Mount once. */
export function useReminderSync() {
  const state = useAppState();
  const due = checkInDue(state, new Date());
  const answered = Object.keys(state.checkIns).length;
  useEffect(() => { void syncReminders(getState()); }, [answered, state.reminderOn, state.trips]);
  useEffect(() => { if (!due) void clearBadge(); }, [due?.day]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onNotificationTap((url) => router.push(url as Href)), []);
}

/** A one-tap "Remind me at 10pm" link for the check-in card. Hidden once it's on. */
export function ReminderPrompt() {
  const state = useAppState();
  const [note, setNote] = useState<string | null>(null);
  if (state.reminderOn) return null;
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityRole="button" onPress={async () => setNote(await setReminder(true))}>
        <Text style={{ color: colours.accent, fontWeight: '600', fontSize: 14 }}>🔔 Remind me at 10pm every evening</Text>
      </Pressable>
      {note ? <Muted>{note}</Muted> : needsHomeScreen() ? <Muted>On iPhone this needs the website on your Home Screen.</Muted> : null}
    </View>
  );
}

/** The on/off switch for the Limit tab. */
export function ReminderSwitch() {
  const state = useAppState();
  const [note, setNote] = useState<string | null>(null);
  return (
    <Card style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Title>Reminders</Title>
          <Muted>“Did you forget anything today?” at 10pm, with a 1 on the app icon until you answer. And “Your week is ready” every Monday at 9am.</Muted>
        </View>
        <Switch value={state.reminderOn} trackColor={{ true: colours.accent }} accessibilityLabel="Reminders"
          onValueChange={async (v) => setNote(await setReminder(v))} />
      </View>
      {note ? <Muted>{note}</Muted> : null}
    </Card>
  );
}
