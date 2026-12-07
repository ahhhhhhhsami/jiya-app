import { useCallback, useEffect, useState } from 'react';
import {
  collection, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch,
} from 'firebase/firestore';
import { db, isConfigured, silentSignIn } from './firebase';

// EXPO_PUBLIC_MOCK=1 builds a version with an in-memory fake database, used only for testing the screens.
const MOCK = process.env.EXPO_PUBLIC_MOCK === '1';
const normalize = (w) => w.trim().toLowerCase();

// ---------- in-memory fake (testing only) ----------
const fake = { member: false, photos: [], full: {}, listeners: new Set() };
const emit = () => fake.listeners.forEach((f) => f([...fake.photos]));

// ---------- membership: a phone joins by writing the secret word ----------
export function useMembership() {
  const [status, setStatus] = useState('checking'); // checking | locked | unlocked | offline
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      if (MOCK) return setStatus(fake.member ? 'unlocked' : 'locked');
      if (!isConfigured) return setStatus('offline');
      try {
        const user = await silentSignIn();
        const snap = await getDoc(doc(db, 'members', user.uid));
        setStatus(snap.exists() ? 'unlocked' : 'locked');
      } catch (e) {
        setError(e.code || e.message || '');
        setStatus('offline');
      }
    })();
  }, []);

  const unlock = useCallback(async (word) => {
    if (MOCK) {
      if (normalize(word) !== 'test') return false;
      fake.member = true;
      setStatus('unlocked');
      return true;
    }
    try {
      const user = await silentSignIn();
      await setDoc(doc(db, 'members', user.uid), { code: normalize(word) });
      setStatus('unlocked');
      return true;
    } catch {
      return false; // the database rules refused the word
    }
  }, []);

  return { status, error, unlock };
}

const sortPhotos = (list) =>
  [...list].sort((a, b) => (b.takenOn || '').localeCompare(a.takenOn || '') || (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));

// ---------- the timeline (live) ----------
export function usePhotos(enabled) {
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = (list) => setPhotos(sortPhotos(list));
      fake.listeners.add(f);
      f(fake.photos);
      return () => fake.listeners.delete(f);
    }
    const q = query(collection(db, 'photos'), orderBy('takenOn', 'desc'), limit(100));
    return onSnapshot(
      q,
      (s) => setPhotos(sortPhotos(s.docs.map((d) => ({ id: d.id, ...d.data() })))),
      (e) => setError(e.code || e.message || 'error')
    );
  }, [enabled]);

  return { photos, error };
}

export async function addPhoto({ thumb, w, h, full, caption, takenOn }) {
  if (MOCK) {
    const id = String(Date.now());
    fake.photos.push({ id, thumb, w, h, caption, takenOn, createdAt: { seconds: Date.now() / 1000 } });
    fake.full[id] = full;
    return emit();
  }
  await silentSignIn();
  const ref = doc(collection(db, 'photos'));
  const batch = writeBatch(db);
  batch.set(ref, { thumb, w, h, caption, takenOn, createdAt: serverTimestamp() });
  batch.set(doc(db, 'photoFull', ref.id), { data: full });
  await batch.commit();
}

export async function loadFull(id) {
  if (MOCK) return fake.full[id] ?? null;
  const snap = await getDoc(doc(db, 'photoFull', id));
  return snap.exists() ? snap.data().data : null;
}

export async function removePhoto(id) {
  if (MOCK) {
    fake.photos = fake.photos.filter((p) => p.id !== id);
    return emit();
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'photos', id));
  batch.delete(doc(db, 'photoFull', id));
  await batch.commit();
}
