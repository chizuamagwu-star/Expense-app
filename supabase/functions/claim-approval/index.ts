// Approve by link. The claimant's app sends one claim (work items only) and its receipt photos; the approver opens
// a link with a secret token, sees the claim, and approves or sends it back with a note; the claimant's app checks
// the answer with its own token. Tokens are random and only their hashes are stored. Nothing here has a user id.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const MAX_PHOTOS = 30;
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const DAILY_CAP = 300;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const token = () => b64url(crypto.getRandomValues(new Uint8Array(24)));
async function hash(t: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function cleanUp() {
  const { data } = await db.from("claim_approvals").select("id, photo_paths").lt("expires_at", new Date().toISOString()).limit(50);
  for (const row of data ?? []) {
    if (row.photo_paths?.length) await db.storage.from("claim-photos").remove(row.photo_paths);
    await db.from("claim_approvals").delete().eq("id", row.id);
  }
}

async function find(id: unknown, field: "owner_hash" | "view_hash", t: unknown) {
  if (typeof id !== "string" || !UUID.test(id) || typeof t !== "string" || t.length < 20) return null;
  const { data } = await db.from("claim_approvals").select("*").eq("id", id).eq(field, await hash(t)).maybeSingle();
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "POST only" });
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "bad json" }); }

  if (body.action === "create") {
    const claim = body.claim;
    const photos = Array.isArray(body.photos) ? body.photos.slice(0, MAX_PHOTOS) : [];
    if (!claim || typeof claim !== "object" || JSON.stringify(claim).length > 250000) return reply(400, { error: "bad claim" });
    const since = new Date(Date.now() - 86400000).toISOString();
    const { count } = await db.from("claim_approvals").select("id", { count: "exact", head: true }).gte("created_at", since);
    if ((count ?? 0) >= DAILY_CAP) return reply(429, { error: "busy, try tomorrow" });
    await cleanUp();
    const owner = token(), view = token();
    const { data: row, error } = await db.from("claim_approvals")
      .insert({ owner_hash: await hash(owner), view_hash: await hash(view), claim }).select("id").single();
    if (error || !row) return reply(500, { error: "could not save" });
    const paths: string[] = [];
    for (let i = 0; i < photos.length; i++) {
      const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(String(photos[i]?.dataUrl ?? ""));
      if (!m) continue;
      const bytes = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
      if (bytes.length > MAX_PHOTO_BYTES) continue;
      const path = `${row.id}/${i}.${m[1] === "png" ? "png" : "jpg"}`;
      const up = await db.storage.from("claim-photos").upload(path, bytes, { contentType: `image/${m[1]}` });
      if (!up.error) paths.push(path);
    }
    // Which photo belongs to which purchase: photos[i].line
    const photoLines = photos.map((p: { line?: number }) => (typeof p?.line === "number" ? p.line : -1));
    await db.from("claim_approvals").update({ photo_paths: paths, claim: { ...claim, photoLines } }).eq("id", row.id);
    return reply(200, { id: row.id, ownerToken: owner, viewToken: view });
  }

  if (body.action === "view") {
    const row = await find(body.id, "view_hash", body.t);
    if (!row) return reply(404, { error: "not found or expired" });
    const urls = row.photo_paths.length ? (await db.storage.from("claim-photos").createSignedUrls(row.photo_paths, 3600)).data ?? [] : [];
    return reply(200, { claim: row.claim, photos: urls.map((u: { signedUrl: string }) => u.signedUrl), status: row.status, note: row.note, approverName: row.approver_name, decidedAt: row.decided_at, expiresAt: row.expires_at });
  }

  if (body.action === "decide") {
    const row = await find(body.id, "view_hash", body.t);
    if (!row) return reply(404, { error: "not found or expired" });
    const decision = body.decision === "approved" ? "approved" : body.decision === "sentBack" ? "sentBack" : null;
    if (!decision) return reply(400, { error: "bad decision" });
    const note = typeof body.note === "string" ? body.note.slice(0, 1000) : null;
    const name = typeof body.approverName === "string" ? body.approverName.slice(0, 120) : null;
    const now = new Date();
    await db.from("claim_approvals").update({ status: decision, note, approver_name: name, decided_at: now.toISOString(), expires_at: new Date(now.getTime() + 30 * 86400000).toISOString() }).eq("id", row.id);
    return reply(200, { status: decision });
  }

  if (body.action === "status") {
    const row = await find(body.id, "owner_hash", body.owner);
    if (!row) return reply(404, { error: "not found or expired" });
    return reply(200, { status: row.status, note: row.note, approverName: row.approver_name, decidedAt: row.decided_at });
  }

  if (body.action === "withdraw") {
    const row = await find(body.id, "owner_hash", body.owner);
    if (!row) return reply(200, { ok: true });
    if (row.photo_paths?.length) await db.storage.from("claim-photos").remove(row.photo_paths);
    await db.from("claim_approvals").delete().eq("id", row.id);
    return reply(200, { ok: true });
  }

  return reply(400, { error: "unknown action" });
});
