import * as ImagePicker from 'expo-image-picker';
import * as Manipulator from 'expo-image-manipulator';

const toJpeg = (asset, longest, compress) => {
  const max = Math.max(asset.width || 0, asset.height || 0);
  const size = Math.min(longest, max || longest); // never enlarge
  const resize = asset.height > asset.width ? { height: size } : { width: size };
  return Manipulator.manipulateAsync(asset.uri, [{ resize }], {
    compress,
    format: Manipulator.SaveFormat.JPEG,
    base64: true,
  });
};

// "2025:08:27 10:11:12" -> "2025-08-27"
const exifDay = (exif) => {
  const raw = exif?.DateTimeOriginal || exif?.DateTime;
  const m = typeof raw === 'string' && raw.match(/^(\d{4})[:-](\d{2})[:-](\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

export const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// A small preview and a screen-sized copy, both well under the database's 1 MB-per-item limit.
async function prepare(asset) {
  const thumb = await toJpeg(asset, 640, 0.6);
  let full = await toJpeg(asset, 1280, 0.7);
  if (full.base64.length > 700000) full = await toJpeg(asset, 1024, 0.55);
  if (full.base64.length > 700000) throw new Error('too-big');
  return {
    thumb: `data:image/jpeg;base64,${thumb.base64}`,
    w: thumb.width,
    h: thumb.height,
    full: `data:image/jpeg;base64,${full.base64}`,
    takenOn: exifDay(asset.exif), // null when the photo has no date; the caller supplies one
  };
}

// Choose up to 20 photos at once. Returns null if cancelled, else { items, skipped }.
export async function pickManyAndPrepare(onProgress) {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: 20,
    quality: 1,
    exif: true,
  });
  if (res.canceled || !res.assets?.length) return null;
  const items = [];
  let skipped = 0;
  onProgress?.(0, res.assets.length);
  for (let i = 0; i < res.assets.length; i += 1) {
    try {
      items.push(await prepare(res.assets[i]));
    } catch {
      skipped += 1;
    }
    onProgress?.(i + 1, res.assets.length);
  }
  return { items, skipped };
}

// One photo for the home-screen background (a little larger and portrait-friendly).
export async function pickBackground() {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  let img = await toJpeg(asset, 1600, 0.7);
  if (img.base64.length > 700000) img = await toJpeg(asset, 1280, 0.55);
  if (img.base64.length > 700000) throw new Error('too-big');
  return `data:image/jpeg;base64,${img.base64}`;
}
