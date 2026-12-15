import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Manipulator from 'expo-image-manipulator';
import { addDoc, collection } from 'firebase/firestore';
import { cloudinary } from './config';
import { db, silentSignIn } from './firebase';
import { MAX_VIDEO_BYTES, videosReady } from './video';

const MAX_IMAGE_ORIGINAL = 10 * 1024 * 1024; // Cloudinary free plan limit per image

// Cloudinary makes smaller copies from the stored file just by changing the link.
export const thumbUrl = (url) => url.replace('/upload/', '/upload/w_600,c_limit,q_auto,f_auto/');
export const fullUrl = (url, orig) => (orig ? url : url.replace('/upload/', '/upload/q_auto,f_auto/'));

// Fallback when Cloudinary refuses a photo: keep a compressed copy in Firestore (collection chatImg) and point at it as img:<id>.
async function saveInline(uri, srcW, srcH) {
  let size = 1280;
  let out;
  for (let q = 0.6; q >= 0.3; q -= 0.15) {
    out = await Manipulator.manipulateAsync(uri, [{ resize: (srcH || 0) > (srcW || 0) ? { height: size } : { width: size } }], { compress: q, format: Manipulator.SaveFormat.JPEG, base64: true });
    if (out.base64 && out.base64.length < 850000) break;
    size = 960;
  }
  if (!out?.base64 || out.base64.length >= 900000) throw new Error('That photo is too big to send.');
  await silentSignIn();
  const d = await addDoc(collection(db, 'chatImg'), { data: out.base64 });
  return { url: `img:${d.id}`, w: out.width, h: out.height };
}

export function upload(asset, type, onPercent) {
  return new Promise((resolve, reject) => {
    (async () => {
      const form = new FormData();
      if (Platform.OS === 'web') {
        form.append('file', await (await fetch(asset.uri)).blob(), asset.fileName || type);
      } else {
        form.append('file', { uri: asset.uri, type: asset.mimeType || (type === 'video' ? 'video/mp4' : 'image/jpeg'), name: asset.fileName || (type === 'video' ? 'video.mp4' : 'photo.jpg') });
      }
      form.append('upload_preset', cloudinary.uploadPreset);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/${type}/upload`);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onPercent?.(Math.round((e.loaded / e.total) * 100)); };
      xhr.onerror = () => reject(new Error('No internet connection.'));
      xhr.onload = () => {
        let json = {};
        try { json = JSON.parse(xhr.responseText); } catch { /* handled below */ }
        if (xhr.status >= 200 && xhr.status < 300 && json.secure_url) resolve(json);
        else {
          const msg = json.error?.message || `Upload failed (${xhr.status}).`;
          reject(new Error(/format|not allowed|extension/i.test(msg) ? `${msg} (In Cloudinary, open upload preset "${cloudinary.uploadPreset}" and clear "Allowed formats".)` : msg));
        }
      };
      xhr.send(form);
    })().catch(reject);
  });
}

// Choose up to 6 photos/videos, optimise them (unless `original`), upload, and return message fields.
// Returns null if cancelled, else { items, skipped, error }.
export async function pickAndUpload({ original, onStatus }) {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 6, quality: 1 });
  if (res.canceled || !res.assets?.length) return null;
  const items = [];
  let skipped = 0;
  let error = '';
  const n = res.assets.length;
  for (let i = 0; i < n; i += 1) {
    const a = res.assets[i];
    const say = (pct) => onStatus?.({ i: i + 1, n, pct });
    say(0);
    try {
      if (a.type === 'video') {
        if (!videosReady) throw new Error('Video sending is not set up.');
        if (a.fileSize && a.fileSize > MAX_VIDEO_BYTES) throw new Error('That video is over 100 MB.');
        const r = await upload(a, 'video', say);
        items.push({ kind: 'video', url: r.secure_url, w: r.width || a.width || 0, h: r.height || a.height || 0, orig: !!original });
      } else {
        const keep = original && !(a.fileSize && a.fileSize > MAX_IMAGE_ORIGINAL);
        let file = { uri: a.uri, mimeType: a.mimeType, fileName: a.fileName };
        let w = a.width;
        let h = a.height;
        if (!keep) {
          const size = Math.min(1600, Math.max(a.width || 1600, a.height || 1600));
          const m = await Manipulator.manipulateAsync(a.uri, [{ resize: a.height > a.width ? { height: size } : { width: size } }], { compress: 0.75, format: Manipulator.SaveFormat.JPEG });
          file = { uri: m.uri, mimeType: 'image/jpeg', fileName: 'photo.jpg' };
          w = m.width;
          h = m.height;
        }
        try {
          const r = await upload(file, 'image', say);
          items.push({ kind: 'image', url: r.secure_url, w: r.width || w || 0, h: r.height || h || 0, orig: keep });
        } catch (e) {
          if (!/format|not allowed|extension/i.test(e.message || '')) throw e;
          const r = await saveInline(a.uri, a.width, a.height);
          items.push({ kind: 'image', ...r, orig: false });
        }
      }
    } catch (e) {
      skipped += 1;
      error = e.message || 'Upload failed.';
    }
  }
  return { items, skipped, error };
}

export const STICKERS = [
  { id: 'kiss', e: '😘', t: 'Mwah!' }, { id: 'love', e: '😍', t: 'Love you' }, { id: 'hug', e: '🤗', t: 'Hug?' },
  { id: 'miss', e: '🥺', t: 'Miss you' }, { id: 'cute', e: '🥰', t: 'So cute' }, { id: 'heart', e: '❤️', t: 'My heart' },
  { id: 'night', e: '🌙', t: 'Good night' }, { id: 'morning', e: '☀️', t: 'Good morning' }, { id: 'cheers', e: '🥂', t: 'Cheers' },
  { id: 'mine', e: '💍', t: 'Mine forever' }, { id: 'hot', e: '🔥', t: 'So hot' }, { id: 'naughty', e: '😈', t: 'Naughty' },
  { id: 'aww', e: '😭', t: 'Aww' }, { id: 'lol', e: '😂', t: 'LOL' }, { id: 'sleepy', e: '😴', t: 'Sleepy' },
  { id: 'hungry', e: '🍕', t: 'Hungry' }, { id: 'coffee', e: '☕', t: 'Coffee?' }, { id: 'call', e: '📞', t: 'Call me' },
  { id: 'home', e: '🏠', t: 'Come home' }, { id: 'kisses', e: '💋', t: 'Kisses' },
];
export const stickerOf = (id) => STICKERS.find((x) => x.id === id);

// Voice notes are stored as audio files; Cloudinary re-encodes them to MP3 on the fly so they play on every phone.
export const audioSrc = (url) => (url.includes('/upload/') ? url.replace('/upload/', '/upload/f_mp3/').replace(/\.[a-z0-9]+$/i, '.mp3') : url);
