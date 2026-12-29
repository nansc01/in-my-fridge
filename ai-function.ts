// Supabase: Edge Functions, Deploy a new function, Via Editor. Name it exactly: ai
// Your Claude API key goes in Edge Functions, Secrets, as ANTHROPIC_API_KEY. Never put it in this file.

const TEXT_MODEL = "claude-haiku-5-5";
const PHOTO_AND_PRICE_MODEL = "claude-sonnet-5-6";
const SYSTEM = "You are the kitchen helper inside a home cooking app. Only do cooking, food, recipe and grocery tasks. If a request is about anything else, reply with the JSON {\"error\":true}. Follow the output format asked for exactly.";

const cors = (req: Request) => ({
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": req.headers.get("access-control-request-headers") ?? "authorization, apikey, content-type",
});

Deno.serve(async (req) => {
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors(req) });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  let giveBack = async () => {};
  try {
    const { prompt, images = [], webSearch = false } = await req.json();
    if (typeof prompt !== "string" || !prompt || prompt.length > 60000) return reply(400, { code: "bad_request" });
    if (!Array.isArray(images) || images.length > 6 || images.some((i) => typeof i?.data !== "string" || i.data.length > 3000000 || !/^image\/(jpeg|png|webp)$/.test(i.type))) return reply(400, { code: "bad_photos" });

    // The database checks who is asking and counts the request. A price search counts as 3 for the day.
    // Photo scans and price checks also have a monthly limit.
    const cost = webSearch ? 3 : 1, kind = webSearch ? "price" : images.length ? "photo" : "text";
    const gate = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/use_ai`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: req.headers.get("apikey") ?? "", authorization: req.headers.get("authorization") ?? "" },
      body: JSON.stringify({ cost, kind }),
    });
    if (!gate.ok) return reply(401, { code: "signed_out" });
    const pass = await gate.json();
    if (!pass.ok) return reply(429, { code: "daily_limit", why: pass.why, left: pass.left, limit: pass.limit, again: pass.again });

    // If the AI service fails, the person gets the request back. Supabase provides this key to the function by itself.
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    giveBack = async () => {
      giveBack = async () => {};
      if (!service || !pass.who) return;
      const g = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/give_back_ai`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: service, authorization: `Bearer ${service}` },
        body: JSON.stringify({ who: pass.who, on_day: pass.day, cost, kind }),
      });
      if (!g.ok) console.error("give_back_ai", g.status, await g.text());
    };

    const messages: unknown[] = [{
      role: "user",
      content: [
        ...images.map((i: { type: string; data: string }) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.data } })),
        { type: "text", text: prompt },
      ],
    }];
    let text = "";
    for (let turn = 0; turn < 3; turn++) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "anthropic-version": "2023-06-01", "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "" },
        body: JSON.stringify({
          model: images.length || webSearch ? PHOTO_AND_PRICE_MODEL : TEXT_MODEL,
          max_tokens: 8000, system: SYSTEM, messages,
          ...(webSearch ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 4 }] } : {}),
        }),
      });
      if (!r.ok) {
        console.error("Claude API", r.status, await r.text()); // shown in the function's Logs tab
        await giveBack();
        return reply(502, { code: r.status === 429 || r.status === 529 ? "rate_limited" : "ai_failed" });
      }
      const out = await r.json();
      text += out.content.filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
      if (out.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: out.content });
    }
    return reply(200, { text, left: pass.left });
  } catch (e) {
    console.error(e);
    await giveBack().catch(() => {});
    return reply(500, { code: "ai_failed" });
  }
});
