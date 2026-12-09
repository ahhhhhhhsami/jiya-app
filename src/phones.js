import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';

export function usePhones(enabled) {
  const [numbers, setNumbers] = useState({});
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = () => setNumbers({ ...fake.phones });
      subs.phones.add(f);
      f();
      return () => subs.phones.delete(f);
    }
    return onSnapshot(collection(db, 'phones'), (s) => {
      const o = {};
      s.docs.forEach((d) => { o[d.id] = d.data().number; });
      setNumbers(o);
    }, () => {});
  }, [enabled]);
  return numbers;
}

export async function savePhone(me, number) {
  const n = number.replace(/[^\d+]/g, '');
  if (MOCK) { fake.phones[me] = n; return emit('phones'); }
  await silentSignIn();
  await setDoc(doc(db, 'phones', me), { number: n });
}
