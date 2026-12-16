// Phone app (iPhone and Android): the 10pm reminder is a notification set on the phone itself.
// No server is involved. The app icon shows a 1 until "Did you forget anything?" is answered.
import * as Notifications from 'expo-notifications';
import { upcomingReminders } from '@/domain/checkIn';
import { LAST_WEEK_URL } from '@/domain/insights';
import { eveningReminder } from '@/domain/work';
import { AppState } from '@/domain/types';

export type ReminderResult = { ok: true } | { ok: false; reason: 'denied' | 'unsupported' | 'addToHomeScreen' | 'failed' };

const ID = 'evening-checkin-';
const WEEKLY = 'weekly-insights';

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
  await Promise.all(all.filter((n) => n.identifier.startsWith(ID) || n.identifier === WEEKLY).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Keeps the next three 10pm reminders in step with what has been answered. Run on start and after answering. */
export async function syncReminders(state: AppState): Promise<void> {
  try {
    await clearScheduled();
    if (!state.reminderOn) return;
    for (const at of upcomingReminders(state, new Date())) {
      const m = eveningReminder(state, at);
      await Notifications.scheduleNotificationAsync({
        identifier: `${ID}${at.toISOString().slice(0, 10)}`,
        content: { title: m.title, body: m.body, badge: 1, data: { url: m.url } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    }
    // Every Monday at 9am: last week's Insights. Weekday 2 is Monday here (1 is Sunday).
    await Notifications.scheduleNotificationAsync({
      identifier: WEEKLY,
      content: { title: 'Your week is ready', body: 'See where your money went last week.', data: { url: LAST_WEEK_URL } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 2, hour: 9, minute: 0 },
    });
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

/** Opens the screen a tapped notification points to. Returns a function that stops listening. */
export function onNotificationTap(open: (url: string) => void): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const url = r.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) open(url);
  });
  return () => sub.remove();
}

export type PushAddress = { endpoint: string; p256dh: string; auth: string };
/** The phone app tells you the answer when you open the claim; answer notifications are website-only for now. */
export const approvalNoticeSupport = (): 'yes' | 'homeScreen' | 'no' => 'no';
export const approvalPushAddress = (): Promise<PushAddress | null> => Promise.resolve(null);
