// Website: the 10pm reminder is a web push sent by the evening-reminder server function.
// Only the browser's push address is kept on the server, with nothing else attached.
// On iPhone this only works once the site is added to the Home Screen (iOS 16.4+).
import { AppState } from '@/domain/types';
import { rpc } from './sharedServer';
import { serverConfigured } from './config';

export type ReminderResult = { ok: true } | { ok: false; reason: 'denied' | 'unsupported' | 'addToHomeScreen' | 'failed' };

const isIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** On iPhone the website must be added to the Home Screen before it can get notifications. */
export const needsHomeScreen = () => isIos() && !isStandalone();

function keyBytes(base64url: string): Uint8Array {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
  const raw = atob(b64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration('/')) ?? navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export async function turnOnReminder(_state: AppState): Promise<ReminderResult> {
  if (needsHomeScreen()) return { ok: false, reason: 'addToHomeScreen' };
  if (!supported() || !serverConfigured()) return { ok: false, reason: 'unsupported' };
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return { ok: false, reason: 'denied' };
    const key = await rpc('reminder_public_key', {});
    if (typeof key !== 'string' || key.length < 40) return { ok: false, reason: 'failed' };
    const reg = await registration();
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource }));
    const json = sub.toJSON();
    await rpc('save_push', { p_endpoint: json.endpoint, p_p256dh: json.keys?.p256dh, p_auth: json.keys?.auth });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export async function turnOffReminder(): Promise<void> {
  try {
    if (!supported()) return;
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await rpc('delete_push', { p_endpoint: sub.endpoint }).catch(() => undefined);
      await sub.unsubscribe();
    }
  } catch { /* already off */ }
  await clearBadge();
}

/** The server sends at 10pm and on Monday at 9am to every saved browser, so there is nothing to schedule here. */
export async function syncReminders(_state: AppState): Promise<void> {}

export async function clearBadge(): Promise<void> {
  try {
    await (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.();
    const reg = supported() ? await navigator.serviceWorker.getRegistration('/') : undefined;
    (await reg?.getNotifications())?.forEach((n) => n.close());
  } catch { /* nothing to clear */ }
}

/** On the website the service worker opens the right page itself. */
export function onNotificationTap(_open: (url: string) => void): () => void { return () => undefined; }

export type PushAddress = { endpoint: string; p256dh: string; auth: string };
/** Can this browser get a notification when an approver answers? 'homeScreen': iPhone, add the site to the Home Screen first. */
export const approvalNoticeSupport = (): 'yes' | 'homeScreen' | 'no' =>
  needsHomeScreen() ? 'homeScreen' : supported() && serverConfigured() ? 'yes' : 'no';

/**
 * Asks to allow notifications (call it straight from the tap, before anything else waits) and returns this browser's
 * push address, or null. Only this address goes with the approval; it is deleted with it.
 */
export function approvalPushAddress(): Promise<PushAddress | null> {
  if (approvalNoticeSupport() !== 'yes') return Promise.resolve(null);
  const asked = Notification.permission === 'granted' ? Promise.resolve('granted' as NotificationPermission) : Notification.requestPermission();
  return asked.then(async (permission) => {
    if (permission !== 'granted') return null;
    const key = await rpc('reminder_public_key', {});
    if (typeof key !== 'string' || key.length < 40) return null;
    const reg = await registration();
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource }));
    const json = sub.toJSON();
    return json.endpoint && json.keys?.p256dh && json.keys?.auth ? { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth } : null;
  }).catch(() => null);
}
