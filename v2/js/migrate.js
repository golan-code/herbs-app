// מעבר מהכתובת הישנה (golan-code.github.io/herbs-app) לכתובת החדשה.
// דף המעבר בכתובת הישנה (tools/old-site-redirect) שולח לכאן את המועדפים, האחרונים וכו' בפרמטר ?m=.
// כאן הם נשמרים בטלפון פעם אחת (מתמזגים עם מה שכבר יש). קוד ההזמנה מגיע כרגיל ב-?invite=.
// באייפון ב-Safari הפרמטר נשאר בכתובת, כדי שגם האפליקציה ש"מוסיפים למסך הבית" (אחסון נפרד) תקבל אותם.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const LISTS = ['favs', 'recent', 'learned', 'badphotos'];

const u = new URL(location.href), m = u.searchParams.get('m');
if (m != null) {
  try {
    if (!localStorage.getItem('herbs2:migrated')) {
      const o = JSON.parse(m);
      for (const [k, v] of Object.entries(o || {})) {
        if (typeof v !== 'string' || v.length > 20000) continue;
        if (!LISTS.includes(k) && !/^pref:[\w-]{1,40}$/.test(k)) continue;
        const val = JSON.parse(v);
        let out = val;
        if (LISTS.includes(k)) {
          if (!Array.isArray(val) || !val.every(x => typeof x === 'string')) continue;
          const cur = JSON.parse(localStorage.getItem('herbs2:' + k) || '[]');
          out = [...new Set([...(Array.isArray(cur) ? cur : []), ...val])];
          if (k === 'recent') out = [...new Set([...val, ...(Array.isArray(cur) ? cur : [])])].slice(0, 3);
        } else if (localStorage.getItem('herbs2:' + k) != null) continue;
        localStorage.setItem('herbs2:' + k, JSON.stringify(out));
      }
      localStorage.setItem('herbs2:migrated', '1');
    }
  } catch {}
  if (!(IOS && !navigator.standalone)) {
    u.searchParams.delete('m');
    history.replaceState(null, '', u.pathname + u.search + u.hash);
  }
}
