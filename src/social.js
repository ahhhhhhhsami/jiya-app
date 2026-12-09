import { useCallback, useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { couple } from './config';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';
import { notifyOther } from './notify';

// ---------- which of us is holding this phone (chosen once, kept on the phone) ----------
export function useMe() {
  const [me, setMe] = useState(undefined); // undefined = still loading, null = not chosen yet
  useEffect(() => {
    AsyncStorage.getItem('me-v1').then((v) => setMe(v || null)).catch(() => setMe(null));
  }, []);
  const choose = useCallback((name) => {
    setMe(name);
    (name ? AsyncStorage.setItem('me-v1', name) : AsyncStorage.removeItem('me-v1')).catch(() => {});
  }, []);
  return { me, choose };
}
export const otherOf = (me) => (me === couple.me ? couple.her : couple.me);

// ---------- "Open when..." letters ----------
const created = (x) => x.createdAt?.seconds ?? Date.now() / 1000;

export function useLetters(enabled) {
  const [letters, setLetters] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = () => setLetters([...fake.letters].sort((a, b) => created(b) - created(a)));
      subs.letters.add(f);
      f();
      return () => subs.letters.delete(f);
    }
    return onSnapshot(
      query(collection(db, 'letters'), orderBy('createdAt', 'desc')),
      (s) => setLetters(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => setError(e.code || e.message || 'error')
    );
  }, [enabled]);
  return { letters, error };
}

export async function addLetter({ title, body, from, unlockAt }) {
  if (MOCK) {
    fake.letters.push({ id: `l${Date.now()}`, title, body, from, unlockAt: unlockAt || null, createdAt: { seconds: Date.now() / 1000 } });
    return emit('letters');
  }
  await silentSignIn();
  await addDoc(collection(db, 'letters'), { title, body, from, unlockAt: unlockAt || null, createdAt: serverTimestamp() });
  if (!unlockAt) notifyOther('letter', from);
}

export async function markOpened(id) {
  if (MOCK) {
    const l = fake.letters.find((x) => x.id === id);
    if (l) l.openedAt = { seconds: Date.now() / 1000 };
    return emit('letters');
  }
  await updateDoc(doc(db, 'letters', id), { openedAt: serverTimestamp() });
}

export async function removeLetter(id) {
  if (MOCK) {
    fake.letters = fake.letters.filter((x) => x.id !== id);
    return emit('letters');
  }
  await deleteDoc(doc(db, 'letters', id));
}

// ---------- the "thinking of you" heart ----------
export async function sendPing(me) {
  if (MOCK) {
    fake.pings[me] = { at: { seconds: Date.now() / 1000 } };
    return emit('pings');
  }
  await silentSignIn();
  await setDoc(doc(db, 'pings', me), { at: serverTimestamp() });
  notifyOther('heart', me);
}

// Shows the other person's latest heart until it is dismissed. Buzzes when one arrives while the app is open.
export function useIncomingPing(enabled, me) {
  const [ping, setPing] = useState(null);
  const lastSeen = useRef(0);
  const first = useRef(true);
  const other = me ? otherOf(me) : null;

  useEffect(() => {
    if (!enabled || !other) return undefined;
    let alive = true;
    first.current = true;
    const apply = (sec) => {
      if (!alive || !sec) return;
      if (sec > lastSeen.current) {
        setPing({ from: other, at: sec });
        if (!first.current) Vibration.vibrate([0, 200, 100, 200]);
      }
      first.current = false;
    };
    let stop = () => {};
    AsyncStorage.getItem('ping-seen-v1')
      .then((v) => { lastSeen.current = Number(v) || 0; })
      .catch(() => {})
      .then(() => {
        if (!alive) return;
        if (MOCK) {
          const f = () => apply(fake.pings[other]?.at?.seconds);
          subs.pings.add(f);
          stop = () => subs.pings.delete(f);
          f();
          return;
        }
        stop = onSnapshot(doc(db, 'pings', other), (s) => { if (s.exists()) apply(s.data().at?.seconds); }, () => {});
      });
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, other]); // eslint-disable-line react-hooks/exhaustive-deps

  const dismiss = useCallback(() => {
    if (ping) {
      lastSeen.current = ping.at;
      AsyncStorage.setItem('ping-seen-v1', String(ping.at)).catch(() => {});
    }
    setPing(null);
  }, [ping]);
  return { ping, dismiss };
}
