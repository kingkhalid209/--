
const CACHE = 'prayer-shell-v7';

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

// عرض الإشعار بـ 3 مستويات تراجع (Chrome/Android -> Safari/iOS -> الحد الأدنى)
async function showPrayerNotification(title, opts = {}) {
    const body = opts.body || 'حان موعد الصلاة — اضغط «🔊 شغّل الأذان»';
    const tag = opts.tag || 'prayer-notification';
    const prayerKey = (opts.data && opts.data.prayerKey) ? opts.data.prayerKey : (opts.prayerKey || '');
    const withActions = opts.withActions !== false;

    const levels = [];
    if (withActions) {
        levels.push({
            body, dir: 'rtl', lang: 'ar', tag, renotify: true,
            requireInteraction: true,
            vibrate: opts.silent ? [80] : [300, 150, 300],
            silent: !!opts.silent,
            icon: opts.icon || undefined,
            badge: opts.badge || undefined,
            data: { prayerKey },
            actions: [
                { action: 'play-adhan', title: '🔊 شغّل الأذان' },
                { action: 'stop-adhan', title: '⏹ إغلاق' }
            ]
        });
    }
    // مستوى Safari / iOS
    levels.push({
        body, dir: 'rtl', lang: 'ar', tag,
        silent: !!opts.silent,
        icon: opts.icon || undefined,
        data: { prayerKey }
    });
    // الحد الأدنى لأي متصفح
    levels.push({ body, tag, data: { prayerKey } });

    for (const cfg of levels) {
        try {
            if (!cfg.icon) delete cfg.icon;
            if (!cfg.badge) delete cfg.badge;
            await self.registration.showNotification(title || 'أوقات الصلاة', cfg);
            return true;
        } catch (err) {}
    }
    return false;
}

self.addEventListener('push', (e) => {
    let data = {};
    if (e.data) {
        try { data = e.data.json(); }
        catch { data = { body: e.data.text() }; }
    }
    e.waitUntil(showPrayerNotification(data.title || 'أوقات الصلاة', {
        body: data.body || 'حان موعد الصلاة — اضغط «🔊 شغّل الأذان»',
        tag: data.tag || 'prayer-notification',
        icon: data.icon,
        badge: data.badge,
        prayerKey: data.prayerKey || '',
        silent: !!data.silent,
        withActions: data.withActions !== false
    }));
});

self.addEventListener('message', (e) => {
    if (!e.data || e.data.type !== 'notify') return;
    e.waitUntil(showPrayerNotification(e.data.title || 'أوقات الصلاة', e.data.options || {}));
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
