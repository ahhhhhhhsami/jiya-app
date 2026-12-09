import * as Notifications from 'expo-notifications';
import { doc, setDoc } from 'firebase/firestore';
import { pushApi } from './config';
import { db, silentSignIn } from './firebase';

// While the app is open it shows its own screens, so system banners stay quiet.
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: false, shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: false, shouldShowList: false }) });

async function channels() {
  await Notifications.setNotificationChannelAsync('calls', { name: 'Calls', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 800, 400, 800, 400, 800], sound: 'default' });
  await Notifications.setNotificationChannelAsync('hearts', { name: 'Hearts and letters', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250] });
}

async function register(me) {
  await channels();
  const t = await Notifications.getDevicePushTokenAsync();
  await silentSignIn();
  await setDoc(doc(db, 'tokens', me), { android: String(t.data) }, { merge: true });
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
