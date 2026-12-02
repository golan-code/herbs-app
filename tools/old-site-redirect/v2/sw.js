// הכתובת הישנה של האפליקציה. מחליף את ה-service worker הישן בטלפונים: מוחק את המטמון,
// מסיר את עצמו, וטוען מחדש את הדף (שמעביר לכתובת החדשה).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
    await self.registration.unregister();
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.forEach(w => w.navigate(w.url));
  })());
});
