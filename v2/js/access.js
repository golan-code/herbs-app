// גישה לאפליקציה: קוד הזמנה אישי (?invite=CODE) + כניסה עם ה-Gmail שרשום בקוד. הקוד ננעל למכשיר הראשון; מכשיר חדש ממתין לאישור המנהל.
// או או כניסת מנהל עם Google (מ-admin.html, או מהקישור הקטן "כניסת מנהל" במסכי החסימה).
// ההגנה האמיתית בכללי האבטחה (firestore.rules); כאן רק הזרימה והמסכים.
import { auth, db, A, F, ready, isGoogle, signInGoogle, signOut, loadContent, proveGmail } from './firebase.js';

// דרך ליצור קשר שמופיעה במסכי החסימה. whatsapp: מספר בפורמט בינלאומי בלי + (למשל 972501234567)
export const CONTACT = { whatsapp: '972523321490', email: '' };
const FREE_MS = 30 * 60e3;      // חלון המעבר החינם, גם הוא כמו בכללים

const KEY = 'herbs2:invite';
const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: v => { try { localStorage.setItem(KEY, v); } catch {} },
  clear: () => { try { localStorage.removeItem(KEY); } catch {} },
};

// מועד סיום הניסיון של המשתמש הנוכחי (null למנהל), להצגה במסך הבית
export const trial = { ends: null };

const blocked = (kind, info = {}) => Object.assign(new Error(kind), { blocked: kind, ...info });

// אייפון/אייפד ב-Safari (לא מתוך האייקון במסך הבית)
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const IOS_SAFARI = IOS && !navigator.standalone;

// הקוד מהקישור, או השמור בטלפון. נשמר בטלפון רק אחרי שמתברר שזה לא המנהל (ראו gate)
function codeFromUrl() {
  return (new URL(location.href).searchParams.get('invite') || '').trim() || store.get();
}
// הכתובת בשורת הכתובת: עם הקוד או בלעדיו
function setUrlCode(code) {
  const u = new URL(location.href);
  if (code) u.searchParams.set('invite', code); else u.searchParams.delete('invite');
  if (u.href !== location.href) history.replaceState(null, '', u.pathname + u.search + u.hash);
}

// באייפון, האפליקציה שמותקנת ממסך הבית מקבלת אחסון נפרד מ-Safari, ולכן צריכה לקבל את הקוד בכתובת.
// "הוסף למסך הבית" שומר את כתובת הדף, אבל רק אם אין מניפסט (המניפסט קובע כתובת קבועה בלי קוד).
// לכן index.html לא טוען מניפסט באייפון בכלל (הסרה אחרי הטעינה לא מספיקה), וכאן משאירים את הקוד בכתובת.
// המעבר מ-Safari לאפליקציה המותקנת חינם ב-30 הדקות הראשונות.
function iosKeepCode(code) {
  document.querySelector('link[rel=manifest]')?.remove();
  setUrlCode(code);
}

// kind: 'fresh' (קוד פנוי), 'free' (מעבר בחלון החינם)
async function take(uid, code, kind) {
  const b = F.writeBatch(db), ts = F.serverTimestamp();
  b.update(F.doc(db, 'invites', code),
    kind === 'fresh' ? { deviceUid: uid, claimedAt: ts, lastSeen: ts } : { deviceUid: uid, lastSeen: ts });
  b.set(F.doc(db, 'devices', uid), { code, at: ts });
  await b.commit();
}

const ended = d => d.locked || !d.expiresAt || d.expiresAt.toMillis() <= Date.now();
const inFree = d => d.claimedAt && Date.now() < d.claimedAt.toMillis() + FREE_MS;

// תיאור קצר של המכשיר, כדי שהמנהל יזהה בקשה למכשיר חדש
function deviceInfo() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (IOS && /Macintosh/.test(ua)) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'מכשיר אחר';
  const br = /EdgA?\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, IOS && navigator.standalone ? 'מסך הבית' : br].filter(Boolean).join(' · ').slice(0, 120);
}
// y***@gmail.com — רמז לאיזה חשבון להתחבר, בלי לחשוף את כל המייל למי שקיבל את הקישור
const mask = e => (e || '').replace(/^(.)[^@]*/, '$1***');

// מחזיר את רשימת הצמחים, או זורק שגיאה עם blocked = סוג מסך החסימה
export async function gate() {
  const code = codeFromUrl();
  let user = await ready();

  if (isGoogle(user)) {
    // מנהל שפותח קישור של מישהו: לא שומרים את הקוד, כדי שלא ייתפס אם המנהל יתנתק בדפדפן הזה.
    // באייפון הקוד נשאר בכתובת, כדי ש"הוסף למסך הבית" ישמור אותו: האפליקציה במסך הבית לא מחוברת כמנהל וצריכה את הקוד.
    store.clear();
    const urlCode = (new URL(location.href).searchParams.get('invite') || '').trim();
    if (IOS_SAFARI && urlCode) iosKeepCode(urlCode); else setUrlCode(null);
    try { return await loadContent(); }
    catch (e) { if (e.code === 'permission-denied') throw blocked('notadmin'); throw e; }
  }
  if (!code) throw blocked('nocode');
  store.set(code);
  if (IOS_SAFARI) iosKeepCode(code); else setUrlCode(null);
  if (!user) user = (await A.signInAnonymously(auth)).user;
  const uid = user.uid;

  const ref = F.doc(db, 'invites', code);
  const snap = await F.getDoc(ref);
  if (!snap.exists()) throw blocked('invalid');
  const d = snap.data(), name = d.name;
  if (ended(d)) throw blocked('ended', { who: name });

  if (d.deviceUid === uid) {
    // אחרי אישור המנהל, רשומת המכשיר כבר קיימת; בכל מקרה מוודאים
    if (!d.lastSeen || Date.now() - d.lastSeen.toMillis() > 10 * 60e3)
      F.updateDoc(ref, { lastSeen: F.serverTimestamp() }).catch(() => {}); // כניסה אחרונה (לא מחכים)
  } else {
    if (!d.email) throw blocked('noemail', { who: name });
    // המכשיר צריך הוכחה שבעל ה-Gmail הרשום התחבר בו
    const bnd = await F.getDoc(F.doc(db, 'bindings', uid)).catch(() => null);
    if (bnd?.data()?.email !== d.email) {
      const prove = async () => {
        const email = await proveGmail(uid, code, d.email);
        if (email !== d.email) throw blocked('wrong', { who: name, email, prove });
      };
      throw blocked('google', { who: name, hint: mask(d.email), prove });
    }
    if (!d.deviceUid) await take(uid, code, 'fresh');
    else if (inFree(d)) await take(uid, code, 'free');
    else {
      if (d.pendingUid !== uid) {
        const request = () => F.updateDoc(ref, { pendingUid: uid, pendingAt: F.serverTimestamp(), pendingInfo: deviceInfo() });
        // מכשיר שהיה מאושר והגישה הועברה ממנו: לא מבקש לבד (כדי שלא יהיה פינג-פונג אחרי אישור), רק בלחיצה
        const mine = await F.getDoc(F.doc(db, 'devices', uid)).catch(() => null);
        if (mine?.data()?.code === code) throw blocked('replaced', { who: name, request });
        await request().catch(() => {});
      }
      throw blocked('pending', { who: name });
    }
  }

  trial.ends = d.expiresAt.toMillis();
  try { return await loadContent(); }
  catch (e) {
    if (e.code !== 'permission-denied') throw e;
    // כנראה ננעל, פג תוקף או הועבר ממש עכשיו
    const s2 = await F.getDoc(ref).catch(() => null);
    throw blocked(s2?.exists() && ended(s2.data()) ? 'ended' : 'invalid', { who: name });
  }
}

// ---- מסכי חסימה ----
const TEXT = {
  ended: ['תקופת הניסיון הסתיימה', 'תודה שניסית את האפליקציה. כדי להמשיך, אפשר ליצור איתי קשר.', 'תקופת הניסיון שלי הסתיימה'],
  google: ['כניסה עם Google', 'כדי להיכנס, התחברו עם חשבון ה-Google שנרשם עבורכם.', ''],
  wrong: ['החשבון הזה לא מורשה', 'הקישור הזה שייך לחשבון Google אחר. אם התחברתם בטעות, נסו שוב עם החשבון הנכון.', 'אני לא מצליח להיכנס עם חשבון ה-Google שלי'],
  pending: ['ממתין לאישור', 'זה מכשיר חדש. נשלחה בקשה לאישור, ואחרי האישור האפליקציה תיפתח כאן (ותפסיק לעבוד במכשיר הקודם).', 'החלפתי מכשיר, אפשר לאשר את המכשיר החדש?'],
  replaced: ['הגישה הועברה למכשיר אחר', 'הקישור פעיל עכשיו במכשיר אחר. אם אתם רוצים להשתמש דווקא במכשיר הזה, אפשר לבקש להחזיר את הגישה לכאן.', ''],
  noemail: ['הקישור צריך עדכון', 'הקישור הזה עדיין לא מחובר לחשבון Google. אפשר לבקש ממני לעדכן אותו.', 'הקישור שלי צריך עדכון לחשבון Google'],
  invalid: ['הקישור לא פעיל', 'הקישור לא קיים או שבוטל. אפשר לבקש קישור חדש.', 'הקישור שלי לא פעיל'],
  nocode: ['הכניסה בהזמנה בלבד', 'כדי להיכנס צריך קישור אישי. אפשר לבקש אותו ממני.', 'אשמח לקבל קישור לאפליקציה'],
  notadmin: ['החשבון הזה לא מורשה', 'נכנסת עם חשבון Google שאין לו גישה לאפליקציה.', ''],
  error: ['לא ניתן לטעון את הנתונים', 'בדוק את החיבור לאינטרנט ונסה שוב.', ''],
  slow: ['הטעינה לוקחת יותר מדי זמן', 'אם האפליקציה פתוחה גם בלשונית אחרת בדפדפן, כדאי לסגור אותה ולנסות שוב.', ''],
};

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderBlocked(view, err) {
  const kind = err.blocked || 'error';
  const [title, body, ask] = TEXT[kind] || TEXT.error;
  const msg = ['שלום, לגבי אפליקציית צמחי המרפא', err.who && `(${err.who})`, ask && `- ${ask}`].filter(Boolean).join(' ');
  const contact = !ask ? '' : CONTACT.whatsapp
    ? `<a class="btn gate-btn${kind === 'wrong' ? ' alt' : ''}" href="https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">שליחת הודעה בוואטסאפ</a>`
    : `<p class="gate-note">אפשר לפנות למי ששלח לך את הקישור.</p>`;
  document.body.classList.add('gated');
  view.className = 'scr gate';
  view.innerHTML = `<div class="gate-box">
    <img src="../icons/icon-192.png" alt="" width="72" height="72">
    <h1>${title}</h1><p>${body}</p>
    ${kind === 'google' ? `<button class="btn gate-btn" data-act="google">כניסה עם Google</button>
      <p class="gate-note" dir="ltr">${esc(err.hint || '')}</p>` : ''}
    ${kind === 'wrong' ? `<p class="gate-note" dir="ltr">${esc(err.email || '')}</p><button class="btn gate-btn" data-act="google">ניסיון עם חשבון אחר</button>` : ''}
    ${contact}
    ${kind === 'error' || kind === 'slow' ? '<button class="btn gate-btn" data-act="retry">נסה שוב</button>' : ''}
    ${kind === 'replaced' ? '<button class="btn gate-btn" data-act="request">לבקש להחזיר לכאן</button>' : ''}
    ${kind === 'pending' ? '<button class="btn gate-btn alt" data-act="retry">בדיקה אם אושר</button>' : ''}
    ${kind === 'notadmin' ? '<button class="btn gate-btn" data-act="out">יציאה מהחשבון</button>' : ''}
    ${kind === 'notadmin' ? '' : '<button class="gate-admin" data-act="admin">כניסת מנהל</button>'}
  </div>`;
  view.onclick = async e => {
    const b = e.target.closest('[data-act]'), act = b?.dataset.act;
    if (act === 'retry') location.reload();
    if (act === 'out') { await signOut(); location.reload(); }
    // באייפון, לאייקון במסך הבית יש אחסון משלו: אחרי התקנה מחדש המנהל מתחבר כאן פעם אחת.
    // מי שאינו המנהל יקבל "החשבון הזה לא מורשה" (ההגנה בכללי האבטחה).
    if (act === 'admin') {
      try { await signInGoogle(); location.reload(); }
      catch (e) { if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') b.textContent = 'הכניסה נכשלה, נסה שוב'; }
    }
    if (act === 'request') {
      b.disabled = true; b.textContent = 'שולח…';
      try { await err.request(); location.reload(); }
      catch { b.textContent = 'השליחה נכשלה, נסו שוב'; b.disabled = false; }
    }
    if (act === 'google') {
      b.disabled = true;
      try { await err.prove(); location.reload(); }
      catch (e) {
        if (e.blocked) return renderBlocked(view, e);
        b.disabled = false;
        if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
        if (e.code === 'auth/popup-blocked') { b.textContent = 'החלון נחסם, לחצו שוב'; return; }
        b.textContent = 'הכניסה נכשלה, נסו שוב';
      }
    }
  };
}

// ---- טיפ לאייפון: הוספה למסך הבית (מונע מחיקה של Safari אחרי 7 ימים בלי שימוש) ----
export function iosTip() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (!ios || navigator.standalone) return;
  try { if (localStorage.getItem('herbs2:tip')) return; } catch {}
  const share = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11v9h12v-9"/></svg>';
  const el = document.createElement('div');
  el.className = 'ios-tip';
  el.innerHTML = `<b>כדאי להוסיף למסך הבית</b><span>לחצו על ${share} שיתוף ← "הוסף למסך הבית", ומעכשיו פתחו את האפליקציה משם.</span><button aria-label="סגירה">✕</button>`;
  el.querySelector('button').onclick = () => { el.remove(); try { localStorage.setItem('herbs2:tip', '1'); } catch {} };
  document.body.append(el);
}
