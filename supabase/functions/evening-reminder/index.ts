// Sends the 10pm "Did you forget anything today?" reminder to websites added to a home screen.
// Called by a pg_cron job at 21:00 and 22:00 UTC; it only sends when it is 10pm in London,
// so it stays right through summer time. Its keys live in the Vault (see supabase/setup/evening_reminder_schedule.sql).
// Nothing about anyone's spending is known here: every saved address gets the same message.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const londonHour = (d: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(d));

const MESSAGE = JSON.stringify({
  title: "Did you forget anything today?",
  body: "TfL, a quick bite, a bill… add it in two taps.",
  url: "/",
});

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
  if (params.get("force") !== "1" && londonHour(new Date()) !== 22) return Response.json({ sent: 0, skipped: "not 10pm in London" });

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
