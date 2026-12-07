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

// Lets the person choose a photo, then makes a small preview and a screen-sized copy.
// Both are kept well under the database's 1 MB-per-item limit.
export async function pickAndPrepare() {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: true });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];

  const thumb = await toJpeg(asset, 640, 0.6);
  let full = await toJpeg(asset, 1280, 0.7);
  if (full.base64.length > 700000) full = await toJpeg(asset, 1024, 0.55);
  if (full.base64.length > 700000) throw new Error('too-big');

  return {
    thumb: `data:image/jpeg;base64,${thumb.base64}`,
    w: thumb.width,
    h: thumb.height,
    full: `data:image/jpeg;base64,${full.base64}`,
    takenOn: exifDay(asset.exif) || todayYmd(),
  };
}
