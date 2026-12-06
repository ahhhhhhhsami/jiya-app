import { Platform } from 'react-native';
import { updates } from './config';

const base = () => `https://github.com/${updates.repo}/releases/download/latest`;

// Returns { versionCode } when a newer APK is published, otherwise null. Never throws.
export async function checkForUpdate() {
  if (Platform.OS !== 'android' || !updates.repo) return null;
  try {
    const Application = await import('expo-application');
    const current = Number(Application.nativeBuildVersion);
    const res = await fetch(`${base()}/version.json?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) return null;
    const { versionCode } = await res.json();
    return Number.isFinite(current) && versionCode > current ? { versionCode } : null;
  } catch {
    return null;
  }
}

// Downloads the new APK, then opens Android's installer (the person taps Install once).
export async function downloadAndInstall() {
  const { File, Paths } = await import('expo-file-system');
  const { getContentUriAsync } = await import('expo-file-system/legacy');
  const IntentLauncher = await import('expo-intent-launcher');

  const target = new File(Paths.cache, 'jiya-update.apk');
  if (target.exists) target.delete();
  const file = await File.downloadFileAsync(`${base()}/jiya.apk`, target);
  const contentUri = await getContentUriAsync(file.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    type: 'application/vnd.android.package-archive',
    flags: 1 | 268435456, // read permission for the installer + new task
  });
}
