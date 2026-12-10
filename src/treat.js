import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { treat as cfg } from './config';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';
import { notifyOther } from './notify';
import { otherOf } from './social';

export const MOODS = [
  { id: 'happy', e: '😊', t: 'Happy' }, { id: 'loved', e: '🥰', t: 'Loved' }, { id: 'excited', e: '🤩', t: 'Excited' },
  { id: 'calm', e: '😌', t: 'Calm' }, { id: 'tired', e: '😴', t: 'Tired' }, { id: 'sad', e: '😔', t: 'Sad' },
  { id: 'crying', e: '😭', t: 'Crying' }, { id: 'sorrow', e: '💔', t: 'Sorrow' }, { id: 'angry', e: '😠', t: 'Angry' },
  { id: 'hungry', e: '🍕', t: 'Hungry' },
];
export const moodOf = (id) => MOODS.find((m) => m.id === id) || MOODS[0];
export const money = (n = cfg.amount) => `${cfg.currency} ${n.toLocaleString('en-US')}`;

const ymd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const secs = (x) => x.createdAt?.seconds ?? 0;

function useCol(key, enabled, asObject) {
  const [data, setData] = useState(asObject ? {} : []);
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = () => setData(asObject ? { ...fake[key] } : [...fake[key]]);
      subs[key].add(f);
      f();
      return () => subs[key].delete(f);
    }
    return onSnapshot(collection(db, key), (s) => {
      if (asObject) { const o = {}; s.docs.forEach((d) => { o[d.id] = d.data(); }); setData(o); } else setData(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {});
  }, [enabled, key, asObject]);
  return data;
}

export const useTreats = (enabled) => useCol('treats', enabled, false);
export const useMoods = (enabled) => useCol('moods', enabled, true);

export const todaysRequests = (treats, me) => treats.filter((t) => t.from === me && t.id.includes(`_${ymd()}_`));
export const leftToday = (treats, me) => Math.max(0, cfg.perDay - todaysRequests(treats, me).length);

export async function setMood(me, mood) {
  if (MOCK) { fake.moods[me] = { mood, at: { seconds: Date.now() / 1000 } }; return emit('moods'); }
  await silentSignIn();
  await setDoc(doc(db, 'moods', me), { mood, at: serverTimestamp() });
}

export async function requestTreat(me, treats, mood) {
  const used = todaysRequests(treats, me).map((t) => t.id.slice(-1));
  const slot = ['1', '2'].find((n) => !used.includes(n));
  if (!slot) throw new Error('limit');
  const id = `${me}_${ymd()}_${slot}`;
  const to = otherOf(me);
  if (MOCK) {
    fake.treats.push({ id, from: me, to, amount: cfg.amount, mood, status: 'pending', createdAt: { seconds: Date.now() / 1000 } });
    emit('treats');
  } else {
    await silentSignIn();
    await setDoc(doc(db, 'treats', id), { from: me, to, amount: cfg.amount, mood, status: 'pending', createdAt: serverTimestamp() });
    notifyOther('treat', me);
  }
  setMood(me, mood).catch(() => {});
}

// status: 'sent' (payer), 'declined' (payer), 'received' (requester, also sets mood to happy)
export async function respondTreat(t, status, me) {
  if (MOCK) {
    const f = fake.treats.find((x) => x.id === t.id);
    if (f) f.status = status;
    emit('treats');
  } else {
    await silentSignIn();
    const extra = status === 'sent' ? { sentAt: serverTimestamp() } : status === 'received' ? { receivedAt: serverTimestamp() } : {};
    await updateDoc(doc(db, 'treats', t.id), { status, ...extra });
    if (status === 'sent') notifyOther('treatsent', me);
    if (status === 'received') notifyOther('treatok', me);
  }
  if (status === 'received') setMood(me, 'happy').catch(() => {});
}
