import { useCallback, useEffect, useRef, useState } from 'react';
import { addDoc, collection, deleteField, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';
import { notifyOther } from './notify';
import { otherOf } from './social';

const secs = (x) => x?.createdAt?.seconds ?? Date.now() / 1000;

// Latest 100 messages (oldest first) plus when each of us last read the chat.
export function useChat(enabled, me) {
  const [messages, setMessages] = useState([]);
  const [seen, setSeen] = useState({});
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const a = () => setMessages([...fake.chat].sort((x, y) => secs(x) - secs(y)));
      const b = () => setSeen({ ...fake.chatmeta });
      subs.chat.add(a); subs.chatmeta.add(b); a(); b();
      return () => { subs.chat.delete(a); subs.chatmeta.delete(b); };
    }
    const u1 = onSnapshot(query(collection(db, 'chat'), orderBy('createdAt', 'desc'), limit(100)),
      (s) => setMessages(s.docs.map((d) => ({ id: d.id, ...d.data() })).reverse()), () => {});
    const u2 = onSnapshot(collection(db, 'chatmeta'), (s) => {
      const o = {};
      s.docs.forEach((d) => { o[d.id] = d.data().at; });
      setSeen(o);
    }, () => {});
    return () => { u1(); u2(); };
  }, [enabled]);

  const other = me ? otherOf(me) : null;
  const lastFromOther = [...messages].reverse().find((x) => x.from === other);
  const mySeen = seen[me]?.seconds ?? 0;
  const unread = !!lastFromOther && secs(lastFromOther) > mySeen && !!lastFromOther.createdAt;
  return { messages, seen, unread };
}

export function useChatActions(me, messages) {
  const lastNotify = useRef(0);
  const post = useCallback(async (fields) => {
    if (MOCK) {
      fake.chat.push({ id: `c${Date.now()}${Math.random()}`, from: me, ...fields, createdAt: { seconds: Date.now() / 1000 } });
      return emit('chat');
    }
    await silentSignIn();
    await addDoc(collection(db, 'chat'), { from: me, ...fields, createdAt: serverTimestamp() });
    if (Date.now() - lastNotify.current > 60000) { lastNotify.current = Date.now(); notifyOther('chat', me); }
  }, [me]);
  const send = useCallback(async (text, extra) => {
    const t = text.trim().slice(0, 2000);
    if (t) await post({ text: t, ...extra });
  }, [post]);
  const sendMedia = useCallback((item) => post({ text: '', ...item }), [post]);
  const sendSticker = useCallback((id, extra) => post({ text: id, kind: 'sticker', ...extra }), [post]);

  // One reaction per person per message. Passing the emoji you already used removes it.
  const react = useCallback(async (id, emoji) => {
    const mine = messages.find((x) => x.id === id)?.reactions?.[me];
    const next = mine === emoji ? null : emoji;
    if (MOCK) {
      const m = fake.chat.find((x) => x.id === id);
      if (!m) return;
      m.reactions = { ...(m.reactions || {}) };
      if (next) m.reactions[me] = next; else delete m.reactions[me];
      return emit('chat');
    }
    await silentSignIn();
    await updateDoc(doc(db, 'chat', id), { [`reactions.${me}`]: next || deleteField() });
    if (next) notifyOther('react', me);
  }, [me, messages]);

  const markRead = useCallback(async () => {
    if (!me) return;
    if (MOCK) { fake.chatmeta[me] = { seconds: Date.now() / 1000 }; return emit('chatmeta'); }
    try { await silentSignIn(); await setDoc(doc(db, 'chatmeta', me), { at: serverTimestamp() }); } catch { /* next time */ }
  }, [me]);
  return { send, sendMedia, sendSticker, react, markRead };
}
