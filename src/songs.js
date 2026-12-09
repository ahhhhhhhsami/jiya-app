import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';
import { apiGet, notifyOther } from './notify';

const KEEP = 20;
const at = (x) => x.createdAt?.seconds ?? Date.now() / 1000;

export function useSongs(enabled) {
  const [songs, setSongs] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = () => setSongs([...fake.songs].sort((a, b) => at(b) - at(a)));
      subs.songs.add(f);
      f();
      return () => subs.songs.delete(f);
    }
    return onSnapshot(query(collection(db, 'songs'), orderBy('createdAt', 'desc')), (s) => setSongs(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [enabled]);
  return songs;
}

export async function searchSongs(q) {
  if (MOCK) {
    return [1, 2, 3].map((i) => ({ id: `t${i}`, name: `${q} song ${i}`, artist: 'Test Artist', cover: '', url: 'https://open.spotify.com/track/test' }));
  }
  return (await apiGet(`/api/spotify?q=${encodeURIComponent(q)}`)).tracks || [];
}

// Sends a song, then keeps only the newest 20 in the shared list.
export async function sendSong(track, note, me) {
  const entry = { by: me, trackId: track.id, name: track.name, artist: track.artist, cover: track.cover || '', url: track.url, note: (note || '').slice(0, 200) };
  if (MOCK) {
    fake.songs.push({ id: `s${Date.now()}`, ...entry, createdAt: { seconds: Date.now() / 1000 } });
    fake.songs = [...fake.songs].sort((a, b) => at(b) - at(a)).slice(0, KEEP);
    return emit('songs');
  }
  await silentSignIn();
  await addDoc(collection(db, 'songs'), { ...entry, createdAt: serverTimestamp() });
  notifyOther('song', me);
  try {
    const all = await getDocs(query(collection(db, 'songs'), orderBy('createdAt', 'desc')));
    await Promise.all(all.docs.slice(KEEP).map((d) => deleteDoc(doc(db, 'songs', d.id))));
  } catch { /* trimming can wait for next time */ }
}
