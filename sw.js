const APP_NAME = "BRIDGE CHAT";
const PREFIX = "bridge-chat";
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let data = {};
    try {
      if (!event.data) return;
      data = event.data.json();
    } catch (_) {
      return;
    }
    const title = typeof data.title === "string" ? data.title.trim().slice(0, 100) : "";
    const body = typeof data.body === "string" ? data.body.trim().slice(0, 500) : "";
    const tag = typeof data.tag === "string" ? data.tag.trim().slice(0, 180) : "";
    // Fail closed: never show empty or generic fallback notifications.
    if (!title || !body || !tag || !tag.startsWith(PREFIX + "-")) return;
    await self.registration.showNotification(title, {
      body,
      tag,
      data: { url: data.url || "./" },
      renotify: false,
      silent: true
    });
  })());
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const scope = new URL(self.registration.scope);
  const target = new URL((event.notification.data && event.notification.data.url) || "./", scope);
  if (target.origin !== scope.origin || !target.href.startsWith(scope.href)) return;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) {
      if (client.url.startsWith(scope.href)) {
        await client.focus();
        if (client.url !== target.href && "navigate" in client) await client.navigate(target.href);
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
self.addEventListener("install", event => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
