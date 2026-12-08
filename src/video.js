import { Platform } from 'react-native';
import { cloudinary } from './config';

export const MOCK = process.env.EXPO_PUBLIC_MOCK === '1';
export const videosReady = MOCK || !cloudinary.cloudName.startsWith('PASTE') && !cloudinary.uploadPreset.startsWith('PASTE');
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // Cloudinary free plan limit per video

// Cloudinary builds the picture and the phone-friendly MP4 from the stored file just by changing the link.
export const posterUrl = (url) => url.replace('/upload/', '/upload/so_0,w_640,c_limit,f_jpg,q_auto/').replace(/\.[a-z0-9]+$/i, '.jpg');
export const playUrl = (url) => url.replace('/upload/', '/upload/vc_h264,q_auto/').replace(/\.[a-z0-9]+$/i, '.mp4');

// Uploads one video to Cloudinary and reports percent done. Rejects with an Error whose message is human-readable.
export async function uploadVideo(asset, onPercent) {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(asset.uri)).blob();
    form.append('file', blob, asset.fileName || 'video');
  } else {
    form.append('file', { uri: asset.uri, type: asset.mimeType || 'video/mp4', name: asset.fileName || 'video.mp4' });
  }
  form.append('upload_preset', cloudinary.uploadPreset);

  return new Promise((resolve, reject) => {
    const fail = (msg) => { const e = new Error(msg); e.cloud = true; reject(e); };
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/video/upload`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onPercent?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onerror = () => fail('No internet connection.');
    xhr.onload = () => {
      let json = {};
      try { json = JSON.parse(xhr.responseText); } catch { /* handled below */ }
      if (xhr.status >= 200 && xhr.status < 300 && json.secure_url) resolve(json);
      else fail(json.error?.message || `Upload failed (${xhr.status}).`);
    };
    xhr.send(form);
  });
}

export const VIDEO_PLACEHOLDER = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDkKKKKZ0BRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAH/2Q==';
