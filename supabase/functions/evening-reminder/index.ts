// Sends the website reminders to browsers that turned them on (website added to a home screen):
// 10pm every day "Did you forget anything today?", and Monday 9am "Your week is ready".
// Called by a pg_cron job at 08:00, 09:00, 21:00 and 22:00 UTC; it only sends at those London hours,
// so it stays right through summer time. Its keys live in the Vault (see supabase/setup/evening_reminder_schedule.sql).
// Nothing about anyone's spending is known here: every saved address gets the same message.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const londonHour = (d: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(d));

const londonDay = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short" }).format(d);

const EVENING = JSON.stringify({
  title: "Did you forget anything today?",
  body: "TfL, a quick bite, a bill… add it in two taps.",
  url: "/",
});
const WEEKLY = JSON.stringify({
  title: "Your week is ready",
  body: "See where your money went last week.",
  url: "/insights?week=last",
  tag: "weekly-insights",
  badge: false,
});

/** Which message is due now, if any. */
function due(now: Date, forced: string | null): string | null {
  if (forced === "weekly") return WEEKLY;
  if (forced === "1") return EVENING;
  const h = londonHour(now);
  if (h === 22) return EVENING;
  if (h === 9 && londonDay(now) === "Mon") return WEEKLY;
  return null;
}

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: keys } = await db.rpc("reminder_keys").single<{ vapid_public: string; vapid_private: string; cron_secret: string }>();
  if (!keys?.cron_secret || req.headers.get("x-cron-secret") !== keys.cron_secret) return new Response("forbidden", { status: 403 });
  let { vapid_public, vapid_private } = keys;
  if (!vapid_public || !vapid_private) {
    // First call: make the web push key pair and keep it in the Vault. It never leaves the server.
    const made = webpush.generateVAPIDKeys();
    const { error: saveError } = await db.rpc("save_reminder_vapid", { p_public: made.publicKey, p_private: made.privateKey });
    if (saveError) return Response.json({ error: "key save failed" }, { status: 500 });
    const { data: again } = await db.rpc("reminder_keys").single<{ vapid_public: string; vapid_private: string }>();
    vapid_public = again!.vapid_public; vapid_private = again!.vapid_private;
  }
  const params = new URL(req.url).searchParams;
  if (params.get("setup") === "1") return Response.json({ ready: true });
  const MESSAGE = due(new Date(), params.get("force"));
  if (!MESSAGE) return Response.json({ sent: 0, skipped: "nothing due at this London time" });

  webpush.setVapidDetails("mailto:reminders@expenseapp.invalid", vapid_public, vapid_private);
  const { data, error } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").limit(5000);
  if (error) return Response.json({ error: "read failed" }, { status: 500 });

  let sent = 0;
  const gone: string[] = [];
  for (const s of data ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, MESSAGE, { TTL: 4 * 3600, urgency: "normal" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.endpoint); // the browser unsubscribed or the app was removed
    }
  }
  if (gone.length) await db.from("push_subscriptions").delete().in("endpoint", gone);
  return Response.json({ sent, removed: gone.length });
});
