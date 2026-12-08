import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, BackHandler, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import { addPhotos, adoptOrphans, createAlbum, deleteAlbum, loadFull, removePhoto, useAlbums, useOrphans, usePhotos } from './memories';
import { VideoView, useVideoPlayer } from 'expo-video';
import { pickManyAndPrepare, todayYmd } from './pickPhoto';
import { C } from './theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (ymd) => {
  const [y, m, d] = (ymd || '').split('-').map(Number);
  return m ? `${d} ${MONTHS[m - 1]} ${y}` : '';
};
const validDay = (v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const t = new Date(y, m - 1, d);
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const notify = (msg) => (Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Oops', msg));
const confirmAsk = (title, msg, onYes) => {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${msg}`)) onYes();
  } else {
    Alert.alert(title, msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);
  }
};

// Android back button goes up one level instead of closing the app.
function useBack(handler) {
  useEffect(() => {
    if (!handler || Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { handler(); return true; });
    return () => sub.remove();
  }, [handler]);
}

export function Gate({ member, what = 'Memories', children }) {
  const { status, error, unlock } = member;
  if (status === 'checking') return <View style={s.center}><ActivityIndicator color={C.gold} /></View>;
  if (status === 'offline') {
    return (
      <View style={s.center}>
        <Text style={s.title}>{what} aren't ready yet</Text>
        <Text style={s.muted}>Check the internet, or that the database rules are published.{error ? `\n(${error})` : ''}</Text>
      </View>
    );
  }
  if (status === 'locked') return <Lock unlock={unlock} what={what} />;
  return children;
}

export default function MemoriesScreen({ member }) {
  return <Gate member={member}><Albums /></Gate>;
}

function Lock({ unlock, what }) {
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const go = async () => {
    if (!word.trim()) return;
    setBusy(true);
    setWrong(!(await unlock(word)));
    setBusy(false);
  };
  return (
    <View style={s.center}>
      <Text style={s.title}>{what === 'Memories' ? 'Our memories' : 'Our words'}</Text>
      <Text style={s.muted}>Type our secret word to open them.</Text>
      <TextInput
        style={s.input}
        value={word}
        onChangeText={(t) => { setWord(t); setWrong(false); }}
        placeholder="secret word"
        placeholderTextColor={C.dim}
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={go}
      />
      {wrong && <Text style={s.error}>That's not the word. Try again ♥</Text>}
      <Pressable style={s.button} onPress={go} disabled={busy}>
        <Text style={s.buttonText}>{busy ? 'Checking…' : 'Open'}</Text>
      </Pressable>
    </View>
  );
}

// ---------------- album list ----------------
function Albums() {
  const { albums, error } = useAlbums(true);
  const { orphans, clear } = useOrphans(true);
  const [moving, setMoving] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const { width } = useWindowDimensions();
  const cardW = (width - 44 - 14) / 2;
  const open = albums.find((a) => a.id === openId);

  if (open) return <AlbumView album={open} onBack={() => setOpenId(null)} />;

  const bringIn = async () => {
    setMoving(true);
    try {
      const id = await adoptOrphans(orphans);
      clear();
      setOpenId(id);
    } catch {
      notify("Couldn't move them. Check the internet and that the latest rules are published.");
    }
    setMoving(false);
  };

  return (
    <View style={s.flex}>
      <View style={s.header}>
        <Text style={s.title}>Our albums</Text>
        <Pressable style={s.pill} onPress={() => setCreating(true)}>
          <Text style={s.pillText}>+ New album</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={s.gridWrap}>
        {orphans.length > 0 && (
          <View style={[s.card, { width: '100%' }]}>
            <Text style={s.dialogTitle}>{plural(orphans.length, 'earlier photo')} found</Text>
            <Text style={s.dialogText}>These were saved before albums existed. Nothing is lost.</Text>
            <Pressable style={s.button} onPress={bringIn} disabled={moving}>
              <Text style={s.buttonText}>{moving ? 'Moving…' : 'Bring them into an album'}</Text>
            </Pressable>
          </View>
        )}
        {error ? <Text style={s.error}>Couldn't load albums ({error})</Text> : null}
        {!error && albums.length === 0 && (
          <Text style={[s.muted, { width: '100%' }]}>
            Make your first album, like “Our first meetup” ♥{'\n'}Then add photos to it.
          </Text>
        )}
        {albums.map((a) => (
          <Pressable key={a.id} style={[s.albumCard, { width: cardW }]} onPress={() => setOpenId(a.id)}>
            {a.cover ? (
              <Image source={{ uri: a.cover }} style={{ width: cardW, height: cardW }} resizeMode="cover" />
            ) : (
              <View style={[s.emptyCover, { width: cardW, height: cardW }]}><Text style={s.emptyHeart}>♥</Text></View>
            )}
            <View style={s.albumInfo}>
              <Text style={s.albumName} numberOfLines={2}>{a.name}</Text>
              <Text style={s.small}>{plural(a.count || 0, 'item')} · {shortDate(a.date)}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {creating && (
        <NewAlbum
          onClose={() => setCreating(false)}
          onCreated={(id) => { setCreating(false); setOpenId(id); }}
        />
      )}
    </View>
  );
}

function NewAlbum({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim()) return notify('Give the album a name.');
    if (!validDay(date)) return notify('Date should look like 2024-03-10.');
    setBusy(true);
    try {
      onCreated(await createAlbum({ name: name.trim().slice(0, 80), date }));
    } catch {
      setBusy(false);
      notify("Couldn't create it. Check the internet and that the latest rules are published.");
    }
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={s.dialog}>
          <Text style={s.dialogTitle}>New album</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Name, e.g. Our first meetup" placeholderTextColor={C.dim} maxLength={80} />
          <Text style={s.fieldLabel}>When did it start? (albums are ordered by this)</Text>
          <TextInput style={s.input} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={C.dim} autoCapitalize="none" maxLength={10} />
          <Pressable style={s.button} onPress={save} disabled={busy}>
            <Text style={s.buttonText}>{busy ? 'Creating…' : 'Create'}</Text>
          </Pressable>
          <Pressable onPress={onClose} disabled={busy}><Text style={s.later}>Cancel</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

// ---------------- one album ----------------
function AlbumView({ album, onBack }) {
  const { photos, error } = usePhotos(album.id);
  const [prep, setPrep] = useState(null); // { done, total } while shrinking the chosen photos
  const [draft, setDraft] = useState(null); // { items, skipped }
  const [viewing, setViewing] = useState(null); // index
  const { width } = useWindowDimensions();
  const size = (width - 44 - 12) / 3;
  useBack(onBack);

  const add = async () => {
    try {
      const r = await pickManyAndPrepare((done, total) => setPrep({ done, total }));
      if (r?.items.length) setDraft(r);
      else if (r?.needSetup) notify('Videos need one more setup step (Cloudinary), so they were skipped. Photos work as usual.');
      else if (r) notify('Those files were too big or too detailed to save. Videos can be up to 100 MB.');
    } catch {
      notify("Couldn't open those photos.");
    }
    setPrep(null);
  };

  const removeAlbum = () =>
    confirmAsk('Delete this album?', `“${album.name}” and all its photos will be removed for both of you.`, async () => {
      try { await deleteAlbum(album.id); onBack(); } catch { notify("Couldn't delete it."); }
    });

  return (
    <View style={s.flex}>
      <View style={s.header}>
        <Pressable onPress={onBack} hitSlop={12}><Text style={s.back}>‹ Albums</Text></Pressable>
        <Pressable style={s.pill} onPress={add} disabled={!!prep}>
          <Text style={s.pillText}>+ Add</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={s.list}>
        <View style={{ gap: 4 }}>
          <Text style={s.albumTitle}>{album.name}</Text>
          <Text style={s.small}>{plural(album.count || 0, 'item')} · from {shortDate(album.date)}</Text>
        </View>
        {error ? <Text style={s.error}>Couldn't load photos ({error})</Text> : null}
        {!error && photos.length === 0 && <Text style={s.muted}>Nothing here yet. Tap “+ Add” and choose as many photos and videos as you like ♥</Text>}
        <View style={s.thumbs}>
          {photos.map((p, i) => (
            <Pressable key={p.id} onPress={() => setViewing(i)}>
              <Image source={{ uri: p.thumb }} style={{ width: size, height: size, borderRadius: 10 }} resizeMode="cover" />
              {p.kind === 'video' && <View style={s.badge}><Text style={s.badgeText}>▶</Text></View>}
            </Pressable>
          ))}
        </View>
        <Pressable onPress={removeAlbum}><Text style={s.danger}>Delete album</Text></Pressable>
      </ScrollView>

      {prep && prep.total > 0 && (
        <Modal transparent animationType="fade">
          <View style={s.overlay}>
            <View style={[s.dialog, { alignItems: 'center' }]}>
              <ActivityIndicator color={C.gold} />
              <Text style={s.dialogText}>Preparing {prep.done} of {prep.total}…</Text>
            </View>
          </View>
        </Modal>
      )}
      {draft && <AddSheet album={album} draft={draft} onClose={() => setDraft(null)} />}
      {viewing !== null && <Viewer album={album} photos={photos} start={viewing} onClose={() => setViewing(null)} />}
    </View>
  );
}

function AddSheet({ album, draft, onClose }) {
  const { items, skipped } = draft;
  const [caption, setCaption] = useState('');
  const [day, setDay] = useState(todayYmd());
  const [saving, setSaving] = useState(null);
  const undated = items.filter((i) => !i.takenOn).length;

  const save = async () => {
    if (!validDay(day)) return notify('Date should look like 2025-08-27.');
    setSaving({ done: 0, total: items.length, pct: 0 });
    try {
      await addPhotos({ album, items, caption: caption.trim(), fallbackDay: day, onProgress: (done, total, pct) => setSaving({ done, total, pct }) });
      onClose();
    } catch (e) {
      setSaving(null);
      notify(e.cloud ? `Video upload failed: ${e.message}` : "Couldn't save everything. Check the internet and try again.");
    }
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={saving ? undefined : onClose}>
      <View style={s.overlay}>
        <ScrollView contentContainerStyle={s.dialog}>
          <Text style={s.dialogTitle}>{plural(items.length, 'item')} ready</Text>
          <View style={s.strip}>
            {items.slice(0, 4).map((it, i) => (
              it.kind === 'video' ? (
                <View key={i} style={[s.stripImg, s.more]}><Text style={s.moreText}>▶</Text></View>
              ) : (
                <Image key={i} source={{ uri: it.thumb }} style={s.stripImg} resizeMode="cover" />
              )
            ))}
            {items.length > 4 && <View style={[s.stripImg, s.more]}><Text style={s.moreText}>+{items.length - 4}</Text></View>}
          </View>
          {skipped > 0 && <Text style={s.error}>{plural(skipped, 'file')} skipped (too big or too detailed).</Text>}
          {draft.needSetup > 0 && <Text style={s.error}>{plural(draft.needSetup, 'video')} skipped: videos aren't set up yet.</Text>}
          <TextInput
            style={s.input}
            value={caption}
            onChangeText={setCaption}
            placeholder={items.length > 1 ? 'A few words for all of them (optional)' : 'A few words (optional)'}
            placeholderTextColor={C.dim}
            maxLength={200}
            multiline
          />
          <Text style={s.fieldLabel}>
            {undated === 0 ? 'Date' : undated === items.length ? 'Date for these photos' : `Date for the ${undated} photo${undated === 1 ? '' : 's'} without one`}
          </Text>
          <TextInput style={s.input} value={day} onChangeText={setDay} placeholder="YYYY-MM-DD" placeholderTextColor={C.dim} autoCapitalize="none" maxLength={10} />
          <Pressable style={s.button} onPress={save} disabled={!!saving}>
            <Text style={s.buttonText}>{saving ? `Saving ${Math.min(saving.done + 1, saving.total)} of ${saving.total}${saving.pct ? ` (${saving.pct}%)` : ''}…` : 'Save'}</Text>
          </Pressable>
          <Pressable onPress={onClose} disabled={!!saving}><Text style={s.later}>Cancel</Text></Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

function VideoClip({ photo }) {
  const player = useVideoPlayer(photo.url, (p) => { p.loop = false; });
  const ratio = photo.w && photo.h ? photo.w / photo.h : 16 / 9;
  return <VideoView player={player} style={[s.fullPhoto, { aspectRatio: ratio, maxHeight: 520 }]} nativeControls contentFit="contain" />;
}

function Viewer({ album, photos, start, onClose }) {
  const [i, setI] = useState(Math.min(start, photos.length - 1));
  const [full, setFull] = useState(null);
  const photo = photos[i];
  useBack(onClose);

  useEffect(() => {
    if (!photo) { onClose(); return undefined; }
    let alive = true;
    setFull(null);
    if (photo.kind === 'video') return undefined;
    loadFull(photo.id).then((d) => alive && setFull(d)).catch(() => {});
    return () => { alive = false; };
  }, [photo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!photo) return null;
  const del = () =>
    confirmAsk(photo.kind === 'video' ? 'Delete this video?' : 'Delete this photo?', 'It will be removed for both of you.', async () => {
      try { await removePhoto(album.id, photo.id); onClose(); } catch { notify("Couldn't delete it."); }
    });

  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <View style={s.viewer}>
        <ScrollView contentContainerStyle={s.viewerBody}>
          {photo.kind === 'video' ? (
            <VideoClip key={photo.id} photo={photo} />
          ) : (
            <>
              <Image
                source={{ uri: full || photo.thumb }}
                style={[s.fullPhoto, { aspectRatio: photo.w && photo.h ? photo.w / photo.h : 1 }]}
                resizeMode="contain"
              />
              {!full && <ActivityIndicator color={C.gold} />}
            </>
          )}
          {!!photo.caption && <Text style={s.viewerCaption}>{photo.caption}</Text>}
          <Text style={s.small}>{shortDate(photo.takenOn)}</Text>
        </ScrollView>
        <View style={s.viewerBar}>
          <Pressable onPress={() => setI(i - 1)} disabled={i === 0} hitSlop={10}><Text style={[s.nav, i === 0 && s.navOff]}>‹ Prev</Text></Pressable>
          <Text style={s.small}>{i + 1} / {photos.length}</Text>
          <Pressable onPress={() => setI(i + 1)} disabled={i === photos.length - 1} hitSlop={10}><Text style={[s.nav, i === photos.length - 1 && s.navOff]}>Next ›</Text></Pressable>
        </View>
        <View style={s.viewerBar}>
          <Pressable onPress={del}><Text style={s.danger}>Delete</Text></Pressable>
          <Pressable onPress={onClose}><Text style={s.nav}>Close</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 16 },
  title: { color: C.text, fontSize: 28, fontFamily: 'serif' },
  muted: { color: C.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  small: { color: C.muted, fontSize: 12, letterSpacing: 1 },
  error: { color: '#f09aa8', fontSize: 14, textAlign: 'center' },
  fieldLabel: { color: C.muted, fontSize: 12, alignSelf: 'flex-start', letterSpacing: 0.5 },
  input: { alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.06)', borderColor: C.border, borderWidth: 1, borderRadius: 14, color: C.text, fontSize: 16, paddingVertical: 12, paddingHorizontal: 16 },
  button: { backgroundColor: C.gold, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 36, alignSelf: 'stretch', alignItems: 'center' },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '600' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingTop: 18, paddingBottom: 8 },
  pill: { borderColor: C.gold, borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 18 },
  pillText: { color: C.gold, fontSize: 15 },
  back: { color: C.gold, fontSize: 17 },
  gridWrap: { padding: 22, flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  card: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 18, padding: 18, gap: 12 },
  albumCard: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  emptyCover: { backgroundColor: 'rgba(122,31,67,0.35)', alignItems: 'center', justifyContent: 'center' },
  emptyHeart: { color: C.rose, fontSize: 40 },
  albumInfo: { padding: 12, gap: 4 },
  albumName: { color: C.text, fontSize: 16, fontFamily: 'serif' },
  albumTitle: { color: C.text, fontSize: 28, fontFamily: 'serif' },
  list: { padding: 22, gap: 18 },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { position: 'absolute', right: 6, bottom: 6, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999, width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: C.text, fontSize: 11 },
  danger: { color: '#c98a96', fontSize: 14, textAlign: 'center', padding: 8 },
  overlay: { flex: 1, backgroundColor: 'rgba(5,2,6,0.88)', justifyContent: 'center' },
  dialog: { margin: 24, backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 24, padding: 22, gap: 14, alignItems: 'stretch' },
  dialogTitle: { color: C.text, fontSize: 22, fontFamily: 'serif', textAlign: 'center' },
  dialogText: { color: C.muted, fontSize: 15, textAlign: 'center' },
  strip: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  stripImg: { width: 62, height: 62, borderRadius: 10 },
  more: { backgroundColor: 'rgba(122,31,67,0.5)', alignItems: 'center', justifyContent: 'center' },
  moreText: { color: C.text, fontSize: 15 },
  later: { color: C.muted, fontSize: 14, padding: 6, textAlign: 'center' },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerBody: { padding: 16, gap: 12, alignItems: 'center', paddingTop: 48 },
  fullPhoto: { width: '100%', borderRadius: 12 },
  viewerCaption: { color: C.text, fontSize: 19, lineHeight: 28, fontFamily: 'serif', textAlign: 'center' },
  viewerBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingVertical: 12 },
  nav: { color: C.gold, fontSize: 17 },
  navOff: { color: C.dim },
});
