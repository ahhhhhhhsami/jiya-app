import { Platform } from 'react-native';
import { MOCK } from './memories';
import { pushApi } from './config';
import { silentSignIn } from './firebase';

// Tells the Worker to push a notification to the other person. Never blocks or breaks the feature that calls it.
export async function apiGet(path) {
  const user = await silentSignIn();
  const base = Platform.OS === 'web' ? '' : pushApi;
  const r = await fetch(`${base}${path}`, { headers: { authorization: `Bearer ${await user.getIdToken()}` } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status} ${body.error || ''}`.trim());
  return body;
}

export async function notifyOther(kind, me) {
  if (MOCK || !me || pushApi.includes('CHANGE-ME') && Platform.OS !== 'web') return;
  try {
    const user = await silentSignIn();
    const base = Platform.OS === 'web' ? '' : pushApi;
    await fetch(`${base}/api/notify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ kind, from: me }),
    });
  } catch { /* the in-app version still works */ }
}
