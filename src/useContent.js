import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db, isConfigured, silentSignIn } from './firebase';

const CACHE = 'content-v1';

// Live content from Firestore, with the last copy saved on the phone for offline use.
export function useContent() {
  const [content, setContent] = useState({ quotes: [], settings: {} });
  const [uid, setUid] = useState(null);

  useEffect(() => {
    let alive = true;
    const unsubs = [];
    const save = (patch) =>
      setContent((prev) => {
        const next = { ...prev, ...patch };
        AsyncStorage.setItem(CACHE, JSON.stringify(next)).catch(() => {});
        return next;
      });
    const warn = (e) => console.warn(e.message);

    (async () => {
      try {
        const cached = await AsyncStorage.getItem(CACHE);
        if (cached && alive) setContent(JSON.parse(cached));
        if (!isConfigured) return;
        const user = await silentSignIn();
        if (!alive) return;
        setUid(user.uid);
        unsubs.push(
          onSnapshot(
            collection(db, 'quotes'),
            (s) => {
              if (s.metadata.fromCache && s.empty) return;
              save({ quotes: s.docs.map((d) => d.data().text).filter((t) => typeof t === 'string' && t.trim()) });
            },
            warn
          ),
          onSnapshot(
            doc(db, 'settings', 'main'),
            (s) => {
              if (s.metadata.fromCache && !s.exists()) return;
              save({ settings: s.data() ?? {} });
            },
            warn
          )
        );
      } catch (e) {
        warn(e);
      }
    })();

    return () => {
      alive = false;
      unsubs.forEach((u) => u());
    };
  }, []);

  return { ...content, uid };
}
