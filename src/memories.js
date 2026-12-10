import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection, doc, getDoc, getDocs, increment, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, where, writeBatch,
} from 'firebase/firestore';
import { db, isConfigured, silentSignIn } from './firebase';
import { VIDEO_PLACEHOLDER, playUrl, posterUrl, uploadVideo } from './video';

// EXPO_PUBLIC_MOCK=1 builds a version with an in-memory fake database, used only for testing the screens.
export const MOCK = process.env.EXPO_PUBLIC_MOCK === '1';
const normalize = (w) => w.trim().toLowerCase();

// ---------- in-memory fake (testing only) ----------
export const fake = { member: false, albums: [], photos: [], full: {}, bg: null, letters: [], pings: {}, locations: {}, calls: {}, phones: {}, songs: [], spicy: [], sent: [], favs: [], chat: [], chatmeta: {}, treats: [], moods: {} };
if (MOCK && typeof window !== 'undefined') window.__fake = fake; // lets the test script seed data
export const subs = { albums: new Set(), photos: new Set(), bg: new Set(), letters: new Set(), pings: new Set(), locations: new Set(), calls: new Set(), phones: new Set(), songs: new Set(), spicy: new Set(), sent: new Set(), favs: new Set(), chat: new Set(), chatmeta: new Set(), treats: new Set(), moods: new Set() };
export const emit = (k) => subs[k].forEach((f) => f());
const ping = emit;
if (MOCK && typeof window !== 'undefined') window.__emit = emit;

const created = (x) => x.createdAt?.seconds ?? 0;
const byDate = (a, b) => (a.date || '').localeCompare(b.date || '') || created(a) - created(b);
const byTaken = (a, b) => (a.takenOn || '').localeCompare(b.takenOn || '') || created(a) - created(b);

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

// ---------- albums (live), oldest first so they read like our story ----------
export function useAlbums(enabled) {
  const [albums, setAlbums] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = () => setAlbums([...fake.albums].sort(byDate));
      subs.albums.add(f);
      f();
      return () => subs.albums.delete(f);
    }
    return onSnapshot(
      query(collection(db, 'albums'), orderBy('date', 'asc')),
      (s) => setAlbums(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => setError(e.code || e.message || 'error')
    );
  }, [enabled]);
  return { albums, error };
}

export async function createAlbum({ name, date }) {
  if (MOCK) {
    const id = `a${Date.now()}`;
    fake.albums.push({ id, name, date, cover: null, count: 0, createdAt: { seconds: Date.now() / 1000 } });
    ping('albums');
    return id;
  }
  await silentSignIn();
  const ref = doc(collection(db, 'albums'));
  await setDoc(ref, { name, date, cover: null, count: 0, createdAt: serverTimestamp() });
  return ref.id;
}

// ---------- photos of one album (live), oldest first ----------
export function usePhotos(albumId) {
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (MOCK) {
      const f = () => setPhotos(fake.photos.filter((p) => p.albumId === albumId).sort(byTaken));
      subs.photos.add(f);
      f();
      return () => subs.photos.delete(f);
    }
    return onSnapshot(
      query(collection(db, 'photos'), where('albumId', '==', albumId), limit(200)),
      (s) => setPhotos(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byTaken)),
      (e) => setError(e.code || e.message || 'error')
    );
  }, [albumId]);
  return { photos, error };
}

// Saves photos and videos one by one and keeps the album's count and cover up to date.
// Photos keep a small preview + a full copy in the database; videos are uploaded to Cloudinary and only their link is kept.
export async function addPhotos({ album, items, caption, fallbackDay, onProgress }) {
  let hasCover = !!album.cover;
  for (let i = 0; i < items.length; i += 1) {
    onProgress?.(i, items.length, 0);
    const it = items[i];
    const isVideo = it.kind === 'video';
    const base = { albumId: album.id, caption, takenOn: it.takenOn || fallbackDay };

    let data;
    if (isVideo && MOCK) {
      data = { ...base, kind: 'video', url: it.asset.uri, thumb: VIDEO_PLACEHOLDER, w: it.asset.width || 640, h: it.asset.height || 360 };
    } else if (isVideo) {
      const up = await uploadVideo(it.asset, (pct) => onProgress?.(i, items.length, pct));
      data = { ...base, kind: 'video', url: playUrl(up.secure_url), thumb: posterUrl(up.secure_url), w: up.width || 640, h: up.height || 360 };
    } else {
      data = { ...base, thumb: it.thumb, w: it.w, h: it.h };
    }

    if (MOCK) {
      const id = `p${Date.now()}${i}`;
      fake.photos.push({ id, ...data, createdAt: { seconds: Date.now() / 1000 + i } });
      if (!isVideo) fake.full[id] = it.full;
      const a = fake.albums.find((x) => x.id === album.id);
      if (a) { a.count = (a.count || 0) + 1; if (!hasCover) a.cover = data.thumb; }
      ping('photos');
      ping('albums');
    } else {
      await silentSignIn();
      const ref = doc(collection(db, 'photos'));
      const batch = writeBatch(db);
      batch.set(ref, { ...data, createdAt: serverTimestamp() });
      if (!isVideo) batch.set(doc(db, 'photoFull', ref.id), { data: it.full });
      batch.update(doc(db, 'albums', album.id), hasCover ? { count: increment(1) } : { count: increment(1), cover: data.thumb });
      await batch.commit();
    }
    hasCover = true;
  }
  onProgress?.(items.length, items.length, 0);
}

export async function loadFull(id) {
  if (MOCK) return fake.full[id] ?? null;
  const snap = await getDoc(doc(db, 'photoFull', id));
  return snap.exists() ? snap.data().data : null;
}

export async function removePhoto(albumId, id) {
  if (MOCK) {
    fake.photos = fake.photos.filter((p) => p.id !== id);
    const a = fake.albums.find((x) => x.id === albumId);
    if (a) a.count = Math.max(0, (a.count || 1) - 1);
    ping('photos');
    return ping('albums');
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'photos', id));
  batch.delete(doc(db, 'photoFull', id));
  batch.update(doc(db, 'albums', albumId), { count: increment(-1) });
  await batch.commit();
}

export async function deleteAlbum(albumId) {
  if (MOCK) {
    fake.photos = fake.photos.filter((p) => p.albumId !== albumId);
    fake.albums = fake.albums.filter((a) => a.id !== albumId);
    ping('photos');
    return ping('albums');
  }
  // Remove its photos in small batches, then the album itself.
  for (;;) {
    const snap = await getDocs(query(collection(db, 'photos'), where('albumId', '==', albumId), limit(20)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.delete(d.ref);
      batch.delete(doc(db, 'photoFull', d.id));
    });
    await batch.commit();
  }
  const last = writeBatch(db);
  last.delete(doc(db, 'albums', albumId));
  await last.commit();
}

// ---------- the home-screen background: kept privately, shown once a phone has joined ----------
export function useBackground(enabled) {
  const [bg, setBg] = useState(null);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem('bg-v1').then((v) => alive && v && setBg(v)).catch(() => {});
    if (!enabled) return () => { alive = false; };
    if (MOCK) {
      const f = () => alive && fake.bg && setBg(fake.bg);
      subs.bg.add(f);
      f();
      return () => { alive = false; subs.bg.delete(f); };
    }
    const unsub = onSnapshot(
      doc(db, 'photoFull', 'background'),
      (s) => {
        if (!alive || !s.exists()) return;
        const d = s.data().data;
        setBg(d);
        AsyncStorage.setItem('bg-v1', d).catch(() => {});
      },
      () => {}
    );
    return () => { alive = false; unsub(); };
  }, [enabled]);
  return bg;
}

export async function setBackground(dataUri) {
  if (MOCK) {
    fake.bg = dataUri;
    return ping('bg');
  }
  await silentSignIn();
  await setDoc(doc(db, 'photoFull', 'background'), { data: dataUri });
}

// ---------- photos saved before albums existed: offer to bring them into an album ----------
// Those are the oldest photos in the database, so only the first few need to be checked.
export function useOrphans(enabled) {
  const [orphans, setOrphans] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    (async () => {
      try {
        if ((await AsyncStorage.getItem('orphans-done-v1')) === '1') return;
        let list;
        if (MOCK) {
          list = fake.photos.filter((p) => !p.albumId);
        } else {
          const snap = await getDocs(query(collection(db, 'photos'), orderBy('createdAt', 'asc'), limit(50)));
          list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => !p.albumId);
        }
        if (!alive) return;
        if (list.length === 0) await AsyncStorage.setItem('orphans-done-v1', '1');
        else setOrphans(list);
      } catch {
        /* try again next time */
      }
    })();
    return () => { alive = false; };
  }, [enabled]);
  return { orphans, clear: () => setOrphans([]) };
}

export async function adoptOrphans(orphans) {
  const sorted = [...orphans].sort(byTaken);
  const first = sorted[0];
  const date = first.takenOn || new Date().toISOString().slice(0, 10);
  let id;
  if (MOCK) {
    id = `a${Date.now()}`;
    fake.albums.push({ id, name: 'Earlier photos', date, cover: first.thumb, count: sorted.length, createdAt: { seconds: Date.now() / 1000 } });
    sorted.forEach((p) => { const f = fake.photos.find((x) => x.id === p.id); if (f) f.albumId = id; });
    ping('albums');
    ping('photos');
  } else {
    await silentSignIn();
    const albumRef = doc(collection(db, 'albums'));
    id = albumRef.id;
    await setDoc(albumRef, { name: 'Earlier photos', date, cover: first.thumb, count: 0, createdAt: serverTimestamp() });
    for (let i = 0; i < sorted.length; i += 15) {
      const chunk = sorted.slice(i, i + 15);
      const batch = writeBatch(db);
      chunk.forEach((p) => batch.update(doc(db, 'photos', p.id), { albumId: id }));
      batch.update(albumRef, { count: increment(chunk.length) });
      await batch.commit();
    }
  }
  await AsyncStorage.setItem('orphans-done-v1', '1').catch(() => {});
  return id;
}
