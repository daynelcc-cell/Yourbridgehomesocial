import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const VAPID_SUBJECT = "https://daynelcc-cell.github.io/Yourbridgehomesocial/";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function b64u(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ error: "Server configuration missing" }, 500);
  const admin = createClient(url, key, { auth: { persistSession: false } });

  try {
    let { data: config, error } = await admin.rpc("get_push_config");
    if (error) throw error;

    if (!config?.vapid_public || !config?.vapid_private) {
      const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
      const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
      if (!privateJwk.d) throw new Error("Could not export VAPID private key");
      const { error: saveError } = await admin.rpc("store_push_config", {
        p_public: b64u(publicRaw), p_private: privateJwk.d
      });
      if (saveError) throw saveError;
      const refreshed = await admin.rpc("get_push_config");
      if (refreshed.error) throw refreshed.error;
      config = refreshed.data;
    }

    if (req.method === "GET") return json({ vapid_public: config.vapid_public });
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (!config?.webhook_secret || req.headers.get("authorization") !== "Bearer " + config.webhook_secret) {
      return json({ error: "Unauthorized" }, 401);
    }

    const payload = await req.json();
    const userId = String(payload.user_id || "");
    if (!userId) return json({ error: "Missing user_id" }, 400);
    const { data: subscriptions, error: subError } = await admin
      .from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", userId);
    if (subError) throw subError;
    if (!subscriptions?.length) return json({ sent: 0, reason: "no subscriptions" });

    webpush.setVapidDetails(VAPID_SUBJECT, config.vapid_public, config.vapid_private);
    const message = JSON.stringify({
      title: String(payload.title || "Notificación"),
      body: String(payload.body || ""),
      url: String(payload.url || "./"),
      tag: String(payload.tag || "app-notification")
    });
    let sent = 0, expired = 0, failed = 0;
    await Promise.all(subscriptions.map(async (row: any) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          message, { TTL: 86400, urgency: "normal" }
        );
        sent++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) {
          expired++;
          await admin.from("push_subscriptions").delete().eq("id", row.id);
        } else {
          failed++;
          console.error("Web Push send failed", e?.statusCode || e?.message || "unknown");
        }
      }
    }));
    return json({ sent, expired, failed });
  } catch (e) {
    console.error("push-send error", e);
    return json({ error: "Push processing failed" }, 500);
  }
});
