import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';

const TASK = 'jiya-location';
const EVERY = 15 * 60 * 1000;
const android = Platform.OS === 'android';

async function push(me, lat, lng) {
  if (MOCK) {
    fake.locations[me] = { lat, lng, at: { seconds: Date.now() / 1000 } };
    return emit('locations');
  }
  await silentSignIn();
  await setDoc(doc(db, 'locations', me), { lat, lng, at: serverTimestamp() });
}

// Runs in the background on Android, about every 15 minutes, even when the app is closed.
if (android) {
  TaskManager.defineTask(TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const p = data.locations[data.locations.length - 1].coords;
    const me = await AsyncStorage.getItem('me-v1');
    if (me) await push(me, p.latitude, p.longitude).catch(() => {});
  });
}

async function nowAndSend(me) {
  if (MOCK) return push(me, 33.6844, 73.0479);
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  await push(me, p.coords.latitude, p.coords.longitude);
}

async function startBackground() {
  if (!android) return;
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') throw new Error('background');
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: EVERY,
    distanceInterval: 0,
    foregroundService: { notificationTitle: 'Jiya', notificationBody: 'Sharing where you are with your love ♥' },
  });
}

// Whether this phone shares its location, plus the on/off switch.
export function useSharing(enabled, me) {
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState('');
  const last = useRef(0);

  useEffect(() => {
    AsyncStorage.getItem('share-v1').then((v) => setOn(v === '1')).catch(() => {});
  }, []);

  const send = useCallback(async () => {
    if (!me || Date.now() - last.current < 60000) return;
    last.current = Date.now();
    try { await nowAndSend(me); setMsg(''); } catch { setMsg("Couldn't get the location. Is it switched on?"); }
  }, [me]);

  // While the app is open: send on open, when it comes back to the front, and every 15 minutes.
  useEffect(() => {
    if (!enabled || !on || !me) return undefined;
    send();
    if (android) startBackground().catch(() => setMsg('Allow location "all the time" in the phone settings for updates while the app is closed.'));
    const t = setInterval(send, EVERY);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && send());
    return () => { clearInterval(t); sub.remove(); };
  }, [enabled, on, me, send]);

  const toggle = async () => {
    if (on) {
      setOn(false);
      AsyncStorage.setItem('share-v1', '0').catch(() => {});
      if (android) Location.hasStartedLocationUpdatesAsync(TASK).then((s) => s && Location.stopLocationUpdatesAsync(TASK)).catch(() => {});
      return;
    }
    if (!MOCK) {
      const p = await Location.requestForegroundPermissionsAsync();
      if (p.status !== 'granted') return setMsg('Location permission was not allowed.');
    }
    setOn(true);
    AsyncStorage.setItem('share-v1', '1').catch(() => {});
  };
  return { on, toggle, msg, refresh: () => { last.current = 0; send(); } };
}

export function useLocations(enabled) {
  const [locs, setLocs] = useState({});
  useEffect(() => {
    if (!enabled) return undefined;
    if (MOCK) {
      const f = () => setLocs({ ...fake.locations });
      subs.locations.add(f);
      f();
      return () => subs.locations.delete(f);
    }
    return onSnapshot(collection(db, 'locations'), (s) => {
      const o = {};
      s.docs.forEach((d) => { const v = d.data(); o[d.id] = { lat: v.lat, lng: v.lng, at: v.at }; });
      setLocs(o);
    }, () => {});
  }, [enabled]);
  return locs;
}

export function km(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
export const mapsUrl = (p) => `https://www.google.com/maps?q=${p.lat},${p.lng}`;
