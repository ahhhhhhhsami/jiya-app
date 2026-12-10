import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { couple } from './config';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';
import { notifyOther } from './notify';
import { otherOf } from './social';
import { builtInSpicy } from './spicyQuotes';

const NAMES = [couple.me, couple.her];

function useList(key, enabled) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = () => setList([...fake[key]]);
      subs[key].add(f);
      f();
      return () => subs[key].delete(f);
    }
    return onSnapshot(collection(db, key), (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [enabled, key]);
  return list;
}

export function useSpicy(enabled) {
  const added = useList('spicy', enabled);
  const seen = new Set(added.map((x) => x.text));
  return [...builtInSpicy.filter((x) => !seen.has(x.text)), ...added];
}
export const useSent = (enabled) => useList('sent', enabled);
export const useFavs = (enabled) => useList('favs', enabled);

const secs = (x) => x.createdAt?.seconds ?? 0;
export const newestFirst = (a) => [...a].sort((x, y) => secs(y) - secs(x));

// Turns "## for him" style headings into a who-is-it-for tag.
const tagOf = (head) => {
  const h = head.toLowerCase();
  if (/(all|both|everyone|anyone)/.test(h)) return 'both';
  if (/(\bher\b|\bhers\b|jiya|wife|wajeeha|girl)/.test(h)) return 'Jiya';
  if (/(\bhim\b|\bhis\b|sami|husband|boy)/.test(h)) return 'Sami';
  return null;
};

// One quote per line. Lines starting with # (or ending with ":") switch who the next quotes are for.
export function parseQuotes(text, fallback = 'both') {
  let tag = fallback;
  const out = [];
  text.split('\n').forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    const head = line.match(/^#+\s*(.+)$/) || (line.length < 40 && /:$/.test(line) ? [null, line] : null);
    if (head) { tag = tagOf(head[1]) || tag; return; }
    const t = line.replace(/^[-*•\d.)\s]+/, '').replace(/^["“”]+|["“”]+$/g, '').trim();
    if (t.length > 0 && t.length <= 500) out.push({ text: t, for: tag });
  });
  return out;
}

export async function addSpicy(text, me, fallback) {
  const items = parseQuotes(text, fallback);
  if (!items.length) return 0;
  if (MOCK) {
    items.forEach((q, i) => fake.spicy.push({ id: `p${Date.now()}${i}`, ...q, by: me, createdAt: { seconds: Date.now() / 1000 } }));
    emit('spicy');
    return items.length;
  }
  await silentSignIn();
  for (let i = 0; i < items.length; i += 400) {
    const b = writeBatch(db);
    items.slice(i, i + 400).forEach((q) => b.set(doc(collection(db, 'spicy')), { ...q, by: me, createdAt: serverTimestamp() }));
    await b.commit();
  }
  return items.length;
}

export async function sendQuote(text, from) {
  const to = otherOf(from);
  if (MOCK) {
    fake.sent.push({ id: `s${Date.now()}`, text, from, to, createdAt: { seconds: Date.now() / 1000 } });
    return emit('sent');
  }
  await silentSignIn();
  await addDoc(collection(db, 'sent'), { text, from, to, createdAt: serverTimestamp() });
  notifyOther('spicy', from);
}

export async function markSeen(items) {
  const todo = items.filter((x) => !x.seenAt);
  if (!todo.length) return;
  if (MOCK) {
    todo.forEach((x) => { const f = fake.sent.find((y) => y.id === x.id); if (f) f.seenAt = { seconds: Date.now() / 1000 }; });
    return emit('sent');
  }
  await Promise.all(todo.map((x) => updateDoc(doc(db, 'sent', x.id), { seenAt: serverTimestamp() })));
}

export async function toggleFav(text, me, favs) {
  const hit = favs.find((f) => f.text === text);
  if (MOCK) {
    fake.favs = hit ? fake.favs.filter((f) => f.id !== hit.id) : [...fake.favs, { id: `f${Date.now()}`, text, by: me, createdAt: { seconds: Date.now() / 1000 } }];
    return emit('favs');
  }
  await silentSignIn();
  if (hit) await deleteDoc(doc(db, 'favs', hit.id));
  else await addDoc(collection(db, 'favs'), { text, by: me, createdAt: serverTimestamp() });
}

export const pickFor = (list, me) => {
  const other = otherOf(me);
  const pool = list.filter((x) => x.for === other || x.for === 'both');
  const use = pool.length ? pool : list;
  return use.length ? use[Math.floor(Math.random() * use.length)].text : null;
};
export { NAMES };
