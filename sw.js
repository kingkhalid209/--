
const CACHE = 'prayer-shell-v6';

self.addEventListener('install', (e) => {
    self.skipWaiting();
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./'])).catch(() => {}));
});

self.addEventListener('activate', (e) => {
    e.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;
    if (!e.request.url.startsWith(self.location.origin)) return;
    e.respondWith(
        fetch(e.request).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
            return res;
        }).catch(() => caches.match(e.request).then((m) => m || caches.match('./') || Response.error()))
    );
});

self.addEventListener('push', (e) => {
    let data = {};
    try { data = e.data ? e.data.json() : {}; } catch (err) {}
    const opts = {
        body: data.body || 'حان موعد الصلاة — اضغط «🔊 شغّل الأذان»',
        dir: 'rtl',
        lang: 'ar',
        vibrate: [300, 150, 300],
        requireInteraction: true,
        tag: 'prayer-notification',
        renotify: true,
        data: { prayerKey: data.prayerKey || '' },
        actions: [
            { action: 'play-adhan', title: '🔊 شغّل الأذان' },
            { action: 'stop-adhan', title: '⏹ إغلاق' }
        ]
    };
    if (data.icon) opts.icon = data.icon;
    e.waitUntil(self.registration.showNotification(data.title || 'أوقات الصلاة', opts));
});

self.addEventListener('notificationclick', (e) => {
    const action = e.action;
    const prayerKey = (e.notification.data && e.notification.data.prayerKey) ? e.notification.data.prayerKey : '';
    e.notification.close();
    e.waitUntil((async () => {
        const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (action === 'stop-adhan') {
            for (const c of list) c.postMessage({ type: 'STOP_ADHAN' });
            return;
        }
        if (list.length > 0) {
            const target = list[0];
            if ('focus' in target) await target.focus();
            target.postMessage({ type: 'PLAY_ADHAN', prayerKey });
            return;
        }
        const suffix = prayerKey ? `?play=1&prayer=${encodeURIComponent(prayerKey)}` : '?play=1';
        return self.clients.openWindow('./' + suffix);
    })());
});
