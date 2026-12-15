import { doc, setDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { vapidKey } from './config';
import { db, silentSignIn } from './firebase';
import { MOCK } from './memories';

let supported;
export const pushSupported = async () => {
  if (MOCK || vapidKey.includes('CHANGE-ME') || typeof Notification === 'undefined') return false;
  if (supported === undefined) supported = await isSupported().catch(() => false);
  return supported;
};

async function register(me) {
  const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
  await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(), { vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('no token');
  await silentSignIn();
  await setDoc(doc(db, 'tokens', me), { web: token }, { merge: true });
}

export const pushGranted = async () => (await pushSupported()) && Notification.permission === 'granted';
export async function enablePush(me) {
  if (!(await pushSupported())) return false;
  const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (p !== 'granted') return false;
  await register(me);
  return true;
}
export const refreshPush = register;

// Custom notification sounds are an Android feature.
export const loadSounds = async () => ({ hearts: 'default', calls: 'default' });
export const saveSound = async () => {};
