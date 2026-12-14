const CACHE = "repere-shell-v2";
const SHELL = ["./", "index.html", "style.css", "app.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== "repere-data").map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});

const mins = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const inHours = r => { const d = new Date(), n = d.getHours() * 60 + d.getMinutes(), a = mins(r.from), b = mins(r.to); return a <= b ? n >= a && n <= b : n >= a || n <= b; };

async function checkReminders() {
  const c = await caches.open("repere-data");
  const res = await c.match("reminders.json"); if (!res) return;
  const list = await res.json(), now = Date.now(); let changed = false;
  for (const r of list) {
    if (r.on && inHours(r) && now - r.last >= r.every * 60000) {
      r.last = now; changed = true;
      await self.registration.showNotification("Repère", { body: r.text, tag: r.id, icon: "icon-192.png", badge: "icon-192.png", vibrate: [200, 100, 200], renotify: true });
    }
  }
  if (changed) await c.put("reminders.json", new Response(JSON.stringify(list)));
}
self.addEventListener("periodicsync", e => { if (e.tag === "rappels") e.waitUntil(checkReminders()); });
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : clients.openWindow("./")));
});
