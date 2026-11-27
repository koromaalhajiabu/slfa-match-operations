self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) {
    payload = { title: "SLFA Match Operations", body: event.data ? event.data.text() : "You have a new update." };
  }
  const title = payload.title || "SLFA Match Operations";
  const options = {
    body: payload.body || "You have a new matchday update.",
    data: { url: payload.url || "./" },
    tag: payload.tag || "slfa-match-operations",
    renotify: true,
    icon: "./assets/slfa-notification-icon.png",
    badge: "./assets/slfa-notification-icon.png"
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url
    ? event.notification.data.url
    : "./";
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if ("focus" in client) {
        client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  }));
});
