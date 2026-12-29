// كل الكلام مع Firebase هنا. الإيميلات مش هنا: مكانها قواعد الحماية بس (firestore.rules).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, collection, doc, getDocFromServer, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { fromOld } from './ledger.js';

const app = initializeApp({
  apiKey: 'AIzaSyDeNa-5ltXKbwIGghUkEDQKEXqkMtU9cy4',
  authDomain: 'room-expenses-af972.firebaseapp.com',
  projectId: 'room-expenses-af972',
  storageBucket: 'room-expenses-af972.firebasestorage.app',
  messagingSenderId: '249471352888',
  appId: '1:249471352888:web:57b0f7a932b7cfe73e26cd',
});
const auth = getAuth(app);
const db = getFirestore(app);

const PEOPLE = [
  { id: 'ghazy', name: 'غازي', color: '#b5402a' },
  { id: 'mazen', name: 'مازن', color: '#2458a6' },
  { id: 'ahmed', name: 'أحمد', color: '#a35f00' },
  { id: 'hossam', name: 'حسام', color: '#74397f' },
];

// القواعد بتسمح لكل إيميل يفتح people/<اسمه> بس، فاللي بيفتح هو صاحب الحساب.
async function whoAmI() {
  const tries = await Promise.allSettled(PEOPLE.map(p => getDocFromServer(doc(db, 'people', p.id))));
  const mine = PEOPLE.filter((_, i) => tries[i].status === 'fulfilled');
  if (mine.length === 1) return mine[0];
  if (mine.length > 1) throw new Error('setup');
  throw new Error(tries.every(t => t.reason.code === 'permission-denied') ? 'stranger' : 'offline');
}

const REASONS = {
  setup: 'الموقع لسه بيتجهز: قواعد الحماية ماتحطتش في Firebase.',
  stranger: 'الإيميل ده مش مضاف. ادخل بالإيميل اللي اديته لغازي.',
  offline: 'مش قادر أوصل للبيانات. اتأكد من النت وجرب تاني.',
};

// لو النت قاطع، Firestore بيستنى للأبد؛ نرجّع خطأ بعد 10 ثواني.
const withLimit = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 10000))]);

export const store = {
  onUser(cb) {
    onAuthStateChanged(auth, async user => {
      if (!user) return cb(null, []);
      try {
        const me = await whoAmI();
        if (auth.currentUser === user) cb(me, PEOPLE);
      } catch (e) {
        await signOut(auth);
        cb(null, [], REASONS[e.message] || REASONS.offline);
      }
    });
  },
  async signIn() {
    const google = new GoogleAuthProvider();
    google.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, google);
  },
  signOut: () => signOut(auth),
  watch: (me, cb, fail) => onSnapshot(query(collection(db, 'ledger'), where('pair', 'array-contains', me)),
    s => cb(s.docs.map(d => ({ ...d.data(), id: d.id }))), fail),
  newId: () => doc(collection(db, 'ledger')).id,
  // نفس الـ id في كل محاولة، فإعادة الحفظ مابتكررش المصروف
  add: ({ id, ...data }) => withLimit(setDoc(doc(db, 'ledger', id), data)),
  update: (id, { payer, amount, desc, type }) => withLimit(updateDoc(doc(db, 'ledger', id), { payer, amount, desc, type })),
  remove: id => withLimit(deleteDoc(doc(db, 'ledger', id))),

  // مرة واحدة بس: ينسخ سجلات الموقع القديم لحساب غازي ومازن، والأصل بيفضل مكانه
  async moveOld(me) {
    if (me !== 'ghazy') return null;
    const flag = doc(db, 'meta', 'moved');
    if ((await getDocFromServer(flag)).exists()) return null;
    const olds = (await getDocs(collection(db, 'expenses'))).docs;
    const good = olds.map(d => [d.id, fromOld(d.data())]).filter(([, e]) => e);
    for (let i = 0; i < good.length; i += 400) {
      const batch = writeBatch(db);
      good.slice(i, i + 400).forEach(([id, e]) => batch.set(doc(db, 'ledger', 'old_' + id), e));
      await batch.commit();
    }
    await setDoc(flag, { count: good.length, skipped: olds.length - good.length });
    return { count: good.length, skipped: olds.length - good.length };
  },
};
