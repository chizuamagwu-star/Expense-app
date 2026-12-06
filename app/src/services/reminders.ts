// Phone app (iPhone and Android): the 10pm reminder is a notification set on the phone itself.
// No server is involved. The app icon shows a 1 until "Did you forget anything?" is answered.
import * as Notifications from 'expo-notifications';
import { upcomingReminders } from '@/domain/checkIn';
import { AppState } from '@/domain/types';

export type ReminderResult = { ok: true } | { ok: false; reason: 'denied' | 'unsupported' | 'addToHomeScreen' | 'failed' };

const ID = 'evening-checkin-';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }),
});

/** Asks permission and sets up the next reminders. */
export async function turnOnReminder(state: AppState): Promise<ReminderResult> {
  try {
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true } })).granted;
    if (!granted) return { ok: false, reason: 'denied' };
    await syncReminders({ ...state, reminderOn: true });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export async function turnOffReminder(): Promise<void> {
  await clearScheduled();
  await clearBadge();
}

async function clearScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.identifier.startsWith(ID)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Keeps the next three 10pm reminders in step with what has been answered. Run on start and after answering. */
export async function syncReminders(state: AppState): Promise<void> {
  try {
    await clearScheduled();
    if (!state.reminderOn) return;
    for (const at of upcomingReminders(state, new Date())) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${ID}${at.toISOString().slice(0, 10)}`,
        content: { title: 'Did you forget anything today?', body: 'TfL, a quick bite, a bill… add it in two taps.', badge: 1 },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    }
  } catch {
    // Notifications are a nice-to-have: the card in the app still asks.
  }
}

/** Removes the 1 on the app icon and the delivered notification once the question is answered. */
export async function clearBadge(): Promise<void> {
  try {
    await Notifications.setBadgeCountAsync(0);
    await Notifications.dismissAllNotificationsAsync();
  } catch { /* nothing to clear */ }
}

/** iPhone needs the website on the Home Screen first; the phone app never does. */
export const needsHomeScreen = () => false;
