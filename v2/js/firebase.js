// חיבור ל-Firebase (פרויקט golan-herbs-app). משותף לאפליקציה ולדף הניהול.
// הערכים כאן ציבוריים מטבעם; ההגנה על הדאטה היא בכללי האבטחה (firestore.rules).
// במחשב (localhost) מתחברים לאמולטורים המקומיים, אלא אם מוסיפים לכתובת ?prod
const V = '11.0.2';
const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
export const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
export const F = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);

const CONFIG = {
  apiKey: 'AIzaSyCHKNgfQVqlOMpla5lNV_YwIQ-OZm927lw',
  authDomain: 'golan-herbs-app.firebaseapp.com',
  projectId: 'golan-herbs-app',
  storageBucket: 'golan-herbs-app.firebasestorage.app',
  messagingSenderId: '94834754853',
  appId: '1:94834754853:web:90cb0b2d51c5f7b34586cc',
};
const app = initializeApp(CONFIG);

export const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]prod\b/.test(location.search);

export const auth = A.getAuth(app);
// מטמון מקומי: התוכן נשמר בטלפון אחרי הטעינה הראשונה, כדי שיעבוד גם בלי אינטרנט.
// לשונית אחת בלבד מחזיקה את המטמון. לשונית נוספת עובדת מהרשת בלי מטמון.
// (עם מטמון משותף לכמה לשוניות, ב-Safari לשונית חדשה נתקעה על "טוען…" כשלשונית ישנה הייתה פתוחה ברקע)
export const db = F.initializeFirestore(app, {
  localCache: F.persistentLocalCache({ tabManager: F.persistentSingleTabManager() }),
});
if (local) {
  A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

// הוכחת Gmail של משתמש: מופע Firebase נפרד, כדי שהמכשיר יישאר מזוהה כמשתמש האנונימי שלו.
// חיבור ה-Google כאן לא נשמר (רק בזיכרון), ומתנתקים ממנו מיד אחרי ההוכחה.
const gApp = initializeApp(CONFIG, 'gmail-proof');
const gAuth = A.initializeAuth(gApp, { persistence: A.inMemoryPersistence, popupRedirectResolver: A.browserPopupRedirectResolver });
const gdb = F.getFirestore(gApp);
if (local) {
  A.connectAuthEmulator(gAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
  F.connectFirestoreEmulator(gdb, '127.0.0.1', 8080);
}
// מחזיר את המייל שהתחבר. אם הוא המייל הרשום: כותב הוכחה למכשיר uid. אחרת: רושם ניסיון שגוי בקוד.
export async function proveGmail(uid, code, expected) {
  const p = new A.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  const { user } = await A.signInWithPopup(gAuth, p);
  const email = (user.email || '').toLowerCase();
  try {
    if (email === expected) await F.setDoc(F.doc(gdb, 'bindings', uid), { email, at: F.serverTimestamp() });
    else await F.updateDoc(F.doc(gdb, 'invites', code), { wrongEmail: email, wrongAt: F.serverTimestamp() }).catch(() => {});
  } finally { await A.signOut(gAuth).catch(() => {}); }
  return email;
}

export const ready = () => auth.authStateReady().then(() => auth.currentUser);
export const isGoogle = u => !!u && u.providerData.some(p => p.providerId === 'google.com');

export const signInGoogle = () => A.signInWithPopup(auth, new A.GoogleAuthProvider());
export const signOut = () => A.signOut(auth);

// התוכן המקצועי: content/meta + content/herbs-0..n (JSON מחולק לחלקים)
export async function loadContent() {
  const snap = await F.getDocs(F.collection(db, 'content'));
  const n = snap.docs.find(d => d.id === 'meta')?.data().parts || 0;
  const parts = snap.docs.filter(d => /^herbs-\d+$/.test(d.id) && +d.id.slice(6) < n)
    .sort((a, b) => +a.id.slice(6) - +b.id.slice(6));
  if (!n || parts.length !== n) throw Object.assign(new Error('no content'), { code: 'no-content' });
  return JSON.parse(parts.map(d => d.data().json).join(''));
}
