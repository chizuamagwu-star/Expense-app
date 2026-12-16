// Reads a photo of a receipt, a till/card-machine screen or a single item, using Claude Haiku 5.5.
// The Anthropic key lives only here, as the ANTHROPIC_API_KEY secret; the app never sees it.
// Photos are not stored. A daily cap (DAILY_PHOTO_CAP, default 300) protects the AI credit.
import Anthropic from "npm:@anthropic-ai/sdk@1.17.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const MODEL = "claude-haiku-5-5";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const KINDS = ["receipt", "till-screen", "item-photo"] as const;
type Kind = typeof KINDS[number];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["readable", "merchant", "total_pence", "date", "items", "item_name", "vat_pence", "vat_number", "journey"],
  properties: {
    readable: { type: "boolean", description: "false if the photo is too blurry or is not what was asked for" },
    merchant: { type: ["string", "null"], description: "Shop name as printed, e.g. TESCO EXPRESS" },
    total_pence: { type: ["integer", "null"], description: "Amount paid in pence, e.g. 1392 for £13.92" },
    date: { type: ["string", "null"], description: "Purchase date as YYYY-MM-DD, if printed" },
    vat_pence: { type: ["integer", "null"], description: "Total VAT shown on the receipt in pence (already included in prices), or null if not shown" },
    vat_number: { type: ["string", "null"], description: "The shop's VAT registration number as printed (often 'VAT No', 'VAT Reg' or 'VAT number', e.g. GB 123 4567 89), or null if not printed" },
    journey: {
      description: "Where a journey started and ended, if the receipt or ticket shows it (taxi, Uber, Bolt, train, coach, flight, ferry). null otherwise.",
      anyOf: [
        { type: "null" },
        {
          type: "object",
          additionalProperties: false,
          required: ["from", "to", "return_trip"],
          properties: {
            from: { type: ["string", "null"], description: "Start, short: a station or airport name, or street and town or postcode district, never a house or flat number. e.g. 'London Euston', 'Euston Rd, London NW1'" },
            to: { type: ["string", "null"], description: "End, written the same way" },
            return_trip: { type: "boolean", description: "true only if it is a return ticket or the receipt says return" },
          },
        },
      ],
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "price_pence", "quantity", "product", "kind"],
        properties: {
          name: { type: "string", description: "Product as printed, tidied into normal capitalisation" },
          product: { type: ["string", "null"], description: "The same product written in a standard way, brand + product + size, so it matches the same thing bought at another shop, e.g. 'Volvic still water 1.5L' or 'Hovis white bread 800g'. null for discounts, bags and anything that isn't a product." },
          price_pence: { type: "integer", description: "Line total in pence; negative for discounts and savings" },
          quantity: { type: "integer" },
          kind: { type: "string", enum: ["item", "discount", "billDiscount", "charge", "refund"], description: "item: something bought. discount: money off the item line just above it (Clubcard/Nectar price, multibuy or meal deal saving, line discount). billDiscount: money off the whole bill (student or staff discount, voucher, coupon, points spent). charge: added to the bill (service charge, tip, carrier bag, delivery, card surcharge, sales tax added at the till). refund: a returned item." },
        },
      },
    },
    item_name: { type: ["string", "null"], description: "For an item photo: brand, product and size, e.g. Volvic still water 6 x 1.5L" },
  },
};

const INSTRUCTIONS: Record<Kind, string> = {
  receipt:
    "This is a photo of a UK shop receipt. Read the shop name, the total paid, the date, and every product line with its price. " +
    "Label every line with its kind. Put discounts and savings directly after the item they apply to, as negative amounts. " +
    "Bill-wide discounts are negative; charges are positive. A weighed item (0.45 kg @ £2.00/kg) or a multiple (2 x £1.50) is one item line with its line total. " +
    "Leave out subtotal, total, payment lines, change, 'you saved' summaries, points earned and VAT summary lines; put the VAT total in vat_pence and the shop's VAT registration number, if printed, in vat_number. item_name is null. " +
    "If it is a taxi, ride, train, coach, flight or ferry receipt or ticket that shows where the journey started and ended, fill in journey; otherwise journey is null.",
  "till-screen":
    "This is a photo of a till screen or card machine in the UK. Read only the amount to pay into total_pence, and the shop name if shown. items is empty, item_name, vat_number and journey are null.",
  "item-photo":
    "This is a photo of a single product someone bought in the UK. Put its brand, product and size into item_name. " +
    "If a price label is clearly visible, put it in total_pence, otherwise null. items is empty; vat_number and journey are null.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "method" });

  let body: { image_base64?: string; media_type?: string; kind?: string };
  try { body = await req.json(); } catch { return reply(400, { error: "json" }); }
  const kind = body.kind as Kind;
  if (!KINDS.includes(kind)) return reply(400, { error: "kind" });
  if (!body.media_type || !MEDIA_TYPES.includes(body.media_type)) return reply(400, { error: "media_type" });
  if (!body.image_base64 || body.image_base64.length * 0.75 > MAX_IMAGE_BYTES) return reply(413, { error: "image_size" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const cap = Number(Deno.env.get("DAILY_PHOTO_CAP") ?? "300");
  const { data: allowed, error: capError } = await db.rpc("take_photo_read", { p_daily_cap: cap });
  if (capError) return reply(500, { error: "cap_check" });
  if (!allowed) return reply(429, { error: "daily_cap" });

  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: body.media_type as "image/jpeg", data: body.image_base64 } },
          { type: "text", text: INSTRUCTIONS[kind] + " Amounts are in pounds on the photo; return them as whole pence. Never guess a number you can't read: use null." },
        ],
      }],
    });
    if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return reply(422, { error: response.stop_reason });
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return reply(502, { error: "no_output" });
    return reply(200, { kind, reading: JSON.parse(text.text) });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return reply(429, { error: "busy" });
    if (e instanceof Anthropic.APIError) return reply(502, { error: "ai_unavailable" });
    return reply(500, { error: "unexpected" });
  }
});
