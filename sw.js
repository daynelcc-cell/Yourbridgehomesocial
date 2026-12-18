const APP_NAME = "YOUR BRIDGE HOME / BRIDGE CHAT";
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {}
  event.waitUntil(self.registration.showNotification(data.title || APP_NAME, {
    body: data.body || "Tienes una nueva notificación.",
    tag: data.tag || "app-notification",
    data: { url: data.url || "./" },
    renotify: false
  }));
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
