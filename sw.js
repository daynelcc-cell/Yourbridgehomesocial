const APP_NAME = "BRIDGE CHAT";
const PREFIX = "bridge";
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
      "Tienes una nueva notificación en BRIDGE CHAT.",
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
const APP_CACHE = "bridge-chat-pwa-v2";
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(["./", "./index.html", "./manifest.webmanifest", "./icon-winter.svg"]))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("bridge-chat-") && key !== APP_CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) caches.open(APP_CACHE).then(cache => cache.put("./index.html", response.clone()));
      return response;
    }).catch(() => caches.match("./index.html")));
    return;
  }
  if (["/Yourbridgehomesocial/manifest.webmanifest", "/Yourbridgehomesocial/icon-winter.svg"].includes(url.pathname)) {
    event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
  }
});
