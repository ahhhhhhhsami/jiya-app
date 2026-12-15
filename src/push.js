import * as Notifications from 'expo-notifications';
import { doc, setDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GROUPS } from './sounds';
import { pushApi } from './config';
import { db, silentSignIn } from './firebase';

// While the app is open it shows its own screens, so system banners stay quiet.
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: false, shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: false, shouldShowList: false }) });

async function channels() {
  await Notifications.setNotificationChannelAsync('calls', { name: 'Calls', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 800, 400, 800, 400, 800], sound: 'default' });
  await Notifications.setNotificationChannelAsync('hearts', { name: 'Hearts and letters', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250] });
  // One channel per custom sound (see sounds.js).
  for (const [group, g] of Object.entries(GROUPS)) {
    for (const s of g.sounds.filter((x) => x.file)) {
      const call = group === 'calls';
      await Notifications.setNotificationChannelAsync(`${group}_${s.id}`, {
        name: `${call ? 'Calls' : 'Hearts and letters'} · ${s.name}`,
        importance: call ? Notifications.AndroidImportance.MAX : Notifications.AndroidImportance.HIGH,
        vibrationPattern: call ? [0, 800, 400, 800, 400, 800] : [0, 250, 150, 250],
        sound: s.file,
      });
    }
  }
}

export async function loadSounds() {
  const [hearts, calls] = await Promise.all([AsyncStorage.getItem('sound-hearts'), AsyncStorage.getItem('sound-calls')]);
  return { hearts: hearts || 'default', calls: calls || 'default' };
}
// Remembers the choice here and tells the Worker (through the token document) which channel to use.
export async function saveSound(me, group, id) {
  await AsyncStorage.setItem(`sound-${group}`, id);
  await silentSignIn();
  await setDoc(doc(db, 'tokens', me), { [group === 'calls' ? 'cs' : 'hs']: id }, { merge: true });
}

async function register(me) {
  await channels();
  const t = await Notifications.getDevicePushTokenAsync();
  await silentSignIn();
  const snd = await loadSounds();
  await setDoc(doc(db, 'tokens', me), { android: String(t.data), hs: snd.hearts, cs: snd.calls }, { merge: true });
}

export const pushSupported = () => !pushApi.includes('CHANGE-ME'); // stays hidden until push is configured
export async function pushGranted() {
  return (await Notifications.getPermissionsAsync()).status === 'granted';
}
export async function enablePush(me) {
  let p = await Notifications.getPermissionsAsync();
  if (p.status !== 'granted') p = await Notifications.requestPermissionsAsync();
  if (p.status !== 'granted') return false;
  await register(me);
  return true;
}
export const refreshPush = register;
