// Push notifications (Dec 28 2026, Niko · Day 4). Imported into the app's service worker (vite.config.ts importScripts).
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "New notification", body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(d.title || "New notification", {
    body: d.body || "", tag: d.tag, data: { url: d.url || "/" }, icon: "/pwa-192x192.png", badge: "/pwa-192x192.png",
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.location.origin)) { c.focus(); return c.navigate ? c.navigate(url) : undefined; }
    return self.clients.openWindow(url);
  }));
});
