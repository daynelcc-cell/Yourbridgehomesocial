(() => {
  const cfg = window.YBH_PUSH_CONFIG;
  if (!cfg?.client || !cfg?.edgeUrl) return;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    console.info("Este navegador no admite Web Push.");
    return;
  }
  const toBytes = value => {
    const padded = value + "=".repeat((4 - value.length % 4) % 4);
    const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  };
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "🔔 Activar notificaciones";
  button.setAttribute("aria-label", "Activar notificaciones push");
  Object.assign(button.style, {
    position: "fixed", right: "14px", bottom: "18px", zIndex: "99999",
    padding: "12px 16px", borderRadius: "24px", border: "1px solid #d6b45c",
    background: "#111827", color: "#f5d477", fontWeight: "700",
    boxShadow: "0 5px 22px #0006", cursor: "pointer", fontSize: "13px"
  });
  const mount = () => { if (!button.isConnected) document.body.appendChild(button); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();

  button.addEventListener("click", async () => {
    const original = button.textContent;
    button.disabled = true;
    button.textContent = "Activando…";
    try {
      // Request permission immediately inside the user gesture.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("No se concedió permiso para las notificaciones.");
      const { data: { user }, error } = await cfg.client.auth.getUser();
      if (error || !user) throw new Error("Permiso concedido. Ahora inicia sesión y vuelve a pulsar Activar notificaciones.");
      const keyResponse = await fetch(cfg.edgeUrl, { method: "GET" });
      if (!keyResponse.ok) throw new Error("No se pudo obtener la configuración segura de notificaciones.");
      const { vapid_public: vapidPublic } = await keyResponse.json();
      if (!vapidPublic) throw new Error("La clave pública de notificaciones todavía no está disponible.");
      const registration = await navigator.serviceWorker.register(cfg.serviceWorker || "./sw.js", { scope: "./" });
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: toBytes(vapidPublic)
        });
      }
      const sub = subscription.toJSON();
      const { error: saveError } = await cfg.client.from("push_subscriptions").upsert({
        user_id: user.id, endpoint: sub.endpoint,
        p256dh: sub.keys?.p256dh, auth: sub.keys?.auth,
        user_agent: navigator.userAgent
      }, { onConflict: "endpoint" });
      if (saveError) throw saveError;
      button.textContent = "✓ Notificaciones activadas";
      button.style.background = "#173b2b";
      button.style.color = "#c8f7d8";
    } catch (error) {
      alert(error?.message || "No se pudieron activar las notificaciones.");
      button.textContent = original;
      button.disabled = false;
    }
  });
})();