// הכתובת הישנה של האפליקציה. מעביר לכתובת החדשה, ולוקח איתו את קוד ההזמנה והמועדפים מהטלפון.
// אין כאן קוד של האפליקציה ואין נתונים.
(async () => {
  const NEW = 'https://golan-herbs-app.web.app';
  let path = location.pathname.replace(/^\/herbs-app/, '');
  if (!/^\/(v2|v2-d|v2-original)\//.test(path)) path = '/v2/';
  const u = new URL(NEW + path);
  const q = new URLSearchParams(location.search);
  let code = q.get('invite');
  const m = {};
  try {
    code = code || localStorage.getItem('herbs2:invite');
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), mm = /^herbs2:(favs|recent|learned|badphotos|pref:[\w-]{1,40})$/.exec(k);
      if (mm) m[mm[1]] = localStorage.getItem(k);
    }
  } catch {}
  if (code && !/admin\.html$/.test(path)) u.searchParams.set('invite', code);
  if (Object.keys(m).length) u.searchParams.set('m', JSON.stringify(m));
  u.hash = location.hash;
  // ניקוי: הנתונים והחיבור של האפליקציה בכתובת הישנה (לא מחכים יותר משנייה)
  try {
    await Promise.race([new Promise(r => setTimeout(r, 1000)), (async () => {
      const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
      await Promise.all(regs.map(r => r.unregister()));
      const ks = await caches.keys();
      await Promise.all(ks.map(k => caches.delete(k)));
      const dbs = await indexedDB.databases?.() || [];
      dbs.filter(d => /^firebase|^firestore/.test(d.name)).forEach(d => indexedDB.deleteDatabase(d.name));
    })()]);
  } catch {}
  location.replace(u.href);
})();
