import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig } from './config';

export const isConfigured = !firebaseConfig.apiKey.startsWith('PASTE');

let db = null;
let auth = null;
if (isConfigured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app); // keeps the silent sign-in in the browser's storage
  db = getFirestore(app);
}

export async function silentSignIn() {
  await auth.authStateReady();
  return auth.currentUser ?? (await signInAnonymously(auth)).user;
}

export { db };
