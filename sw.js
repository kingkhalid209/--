const CACHE = 'prayer-shell-v6';

self.addEventListener('install', (e) => {
    self.skipWaiting();
    e.waitUntil(
        caches.open(CACHE)
            .then((c) => c.addAll(['./']))
            .catch(() => {})
    );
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
    e.respondWith(
        fetch(e.request).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
            return res;
        }).catch(() => caches.match(e.request).then((m) => m || caches.match('./') || Response.error()))
    );
});

function buildNotificationOptions(data = {}) {
    const options = {
        body: data.body || 'حان موعد الأذان — اضغط لتشغيل الصوت',
        dir: 'rtl',
        lang: 'ar',
        silent: false,
        vibrate: [400, 150, 400, 150, 400],
        requireInteraction: true,
        renotify: true,
        tag: data.tag || 'prayer-notification',
        data: {
            prayerKey: data.prayerKey || '',
            url: data.url || './'
        },
        actions: [
            { action: 'play-adhan', title: '🔊 شغّل الأذان' },
            { action: 'stop-adhan', title: '⏹ إيقاف' }
        ]
    };

    if (data.icon) options.icon = data.icon;
    if (data.badge) options.badge = data.badge;
    return options;
}

self.addEventListener('push', (e) => {
    let data = {};
    try { data = e.data ? e.data.json() : {}; } catch (err) {}

    const title = data.title || 'أوقات الصلاة';
    const options = buildNotificationOptions(data);

    e.waitUntil((async () => {
        await self.registration.showNotification(title, options);
        const list = await self.clients.matchAll({
            type: 'window',
            includeUncontrolled: true
        });
        for (const c of list) {
            c.postMessage({
                type: 'PLAY_ADHAN',
                prayerKey: data.prayerKey || ''
            });
        }
    })());
});

self.addEventListener('message', (e) => {
    if (!e.data) return;

    if (e.data.type === 'SHOW_NOTIFICATION') {
        const title = e.data.title || 'أوقات الصلاة';
        const options = buildNotificationOptions(e.data);
        e.waitUntil(self.registration.showNotification(title, options));
    }

    if (e.data.type === 'CLEAR_NOTIFICATIONS') {
        e.waitUntil((async () => {
            const notes = await self.registration.getNotifications({ tag: 'prayer-notification' });
            for (const n of notes) n.close();
        })());
    }
});

self.addEventListener('notificationclick', (e) => {
    const action = e.action;
    const prayerKey = (e.notification.data && e.notification.data.prayerKey) || '';
    e.notification.close();

    e.waitUntil((async () => {
        const list = await self.clients.matchAll({
            type: 'window',
            includeUncontrolled: true
        });

        if (action === 'stop-adhan') {
            for (const c of list) {
                c.postMessage({ type: 'STOP_ADHAN' });
            }
            return;
        }

        for (const c of list) {
            if ('focus' in c) {
                await c.focus();
                c.postMessage({ type: 'PLAY_ADHAN', prayerKey });
                return;
            }
        }

        if (self.clients.openWindow) {
            const target = `./?playAdhan=1${prayerKey ? '&prayer=' + encodeURIComponent(prayerKey) : ''}`;
            return self.clients.openWindow(target);
        }
    })());
});
