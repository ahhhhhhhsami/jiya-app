import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { addPhoto, loadFull, removePhoto, useMembership, usePhotos } from './memories';
import { pickAndPrepare, todayYmd } from './pickPhoto';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const parts = (ymd) => (ymd || '').split('-').map(Number);
const shortDate = (ymd) => { const [y, m, d] = parts(ymd); return m ? `${d} ${MONTHS[m - 1]} ${y}` : ''; };
const monthTitle = (ymd) => { const [y, m] = parts(ymd); return m ? `${LONG[m - 1]} ${y}` : 'Undated'; };
const validDay = (v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = parts(v);
  const t = new Date(y, m - 1, d);
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d;
};

const notify = (msg) => (Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Oops', msg));
const confirmAsk = (title, msg, onYes) => {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${msg}`)) onYes();
  } else {
    Alert.alert(title, msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);
  }
};

export default function MemoriesScreen() {
  const { status, error, unlock } = useMembership();
  if (status === 'checking') return <View style={s.center}><ActivityIndicator color={gold} /></View>;
  if (status === 'offline') {
    return (
      <View style={s.center}>
        <Text style={s.title}>Memories aren't ready yet</Text>
        <Text style={s.muted}>Check the internet, or that the database rules are published.{error ? `\n(${error})` : ''}</Text>
      </View>
    );
  }
  if (status === 'locked') return <Lock unlock={unlock} />;
  return <Album />;
}

function Lock({ unlock }) {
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
      <Text style={s.title}>Our memories</Text>
      <Text style={s.muted}>Type our secret word to open them.</Text>
      <TextInput
        style={s.input}
        value={word}
        onChangeText={(t) => { setWord(t); setWrong(false); }}
        placeholder="secret word"
        placeholderTextColor="#666"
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

function Album() {
  const { photos, error } = usePhotos(true);
  const [draft, setDraft] = useState(null);
  const [open, setOpen] = useState(null);
  const [picking, setPicking] = useState(false);

  const add = async () => {
    setPicking(true);
    try {
      const p = await pickAndPrepare();
      if (p) setDraft(p);
    } catch (e) {
      notify(e.message === 'too-big' ? 'That photo is too detailed to save. Try another.' : "Couldn't open that photo.");
    }
    setPicking(false);
  };

  const groups = useMemo(() => {
    const out = [];
    photos.forEach((p) => {
      const key = monthTitle(p.takenOn);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(p);
      else out.push({ key, items: [p] });
    });
    return out;
  }, [photos]);

  return (
    <View style={s.flex}>
      <View style={s.header}>
        <Text style={s.title}>Our memories</Text>
        <Pressable style={s.addBtn} onPress={add} disabled={picking}>
          <Text style={s.addText}>{picking ? '…' : '+ Add'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={s.list}>
        {error ? <Text style={s.error}>Couldn't load memories ({error})</Text> : null}
        {!error && photos.length === 0 && (
          <Text style={s.muted}>No memories yet. Tap “+ Add” to put in the first photo ♥</Text>
        )}
        {groups.map((g) => (
          <View key={g.key} style={s.group}>
            <Text style={s.month}>{g.key}</Text>
            {g.items.map((p) => (
              <Pressable key={p.id} style={s.card} onPress={() => setOpen(p)}>
                <Image source={{ uri: p.thumb }} style={[s.photo, { aspectRatio: p.w && p.h ? p.w / p.h : 1 }]} />
                {!!p.caption && <Text style={s.caption}>{p.caption}</Text>}
                <Text style={s.date}>{shortDate(p.takenOn)}</Text>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>

      {draft && <Draft draft={draft} onClose={() => setDraft(null)} />}
      {open && <Viewer photo={open} onClose={() => setOpen(null)} />}
    </View>
  );
}

function Draft({ draft, onClose }) {
  const [caption, setCaption] = useState('');
  const [day, setDay] = useState(draft.takenOn || todayYmd());
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!validDay(day)) return notify('Date should look like 2025-08-27.');
    setSaving(true);
    try {
      await addPhoto({ thumb: draft.thumb, w: draft.w, h: draft.h, full: draft.full, caption: caption.trim(), takenOn: day });
      onClose();
    } catch {
      setSaving(false);
      notify("Couldn't save. Check the internet and that you've unlocked the album.");
    }
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <ScrollView contentContainerStyle={s.dialog}>
          <Text style={s.dialogTitle}>New memory</Text>
          <Image source={{ uri: draft.thumb }} style={[s.preview, { aspectRatio: draft.w / draft.h }]} />
          <TextInput
            style={s.input}
            value={caption}
            onChangeText={setCaption}
            placeholder="A few words (optional)"
            placeholderTextColor="#666"
            maxLength={200}
            multiline
          />
          <TextInput
            style={s.input}
            value={day}
            onChangeText={setDay}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#666"
            autoCapitalize="none"
            maxLength={10}
          />
          <Pressable style={s.button} onPress={save} disabled={saving}>
            <Text style={s.buttonText}>{saving ? 'Saving…' : 'Save'}</Text>
          </Pressable>
          <Pressable onPress={onClose} disabled={saving}><Text style={s.later}>Cancel</Text></Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Viewer({ photo, onClose }) {
  const [full, setFull] = useState(null);
  useEffect(() => {
    let alive = true;
    loadFull(photo.id).then((d) => alive && setFull(d)).catch(() => {});
    return () => { alive = false; };
  }, [photo.id]);

  const del = () =>
    confirmAsk('Delete this memory?', 'It will be removed for both of you.', async () => {
      try { await removePhoto(photo.id); onClose(); } catch { notify("Couldn't delete it."); }
    });

  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <View style={s.viewer}>
        <ScrollView contentContainerStyle={s.viewerBody}>
          <Image
            source={{ uri: full || photo.thumb }}
            style={[s.fullPhoto, { aspectRatio: photo.w && photo.h ? photo.w / photo.h : 1 }]}
            resizeMode="contain"
          />
          {!full && <ActivityIndicator color={gold} />}
          {!!photo.caption && <Text style={s.viewerCaption}>{photo.caption}</Text>}
          <Text style={s.date}>{shortDate(photo.takenOn)}</Text>
        </ScrollView>
        <View style={s.viewerBar}>
          <Pressable onPress={del}><Text style={s.delete}>Delete</Text></Pressable>
          <Pressable onPress={onClose}><Text style={s.close}>Close</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const gold = '#d9b36c';
const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 16 },
  title: { color: '#fff', fontSize: 28, fontFamily: 'serif', textAlign: 'center' },
  muted: { color: '#8a8a8a', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  error: { color: '#e08a8a', fontSize: 14, textAlign: 'center' },
  input: { alignSelf: 'stretch', backgroundColor: '#0f0f0f', borderColor: '#2f2f2f', borderWidth: 1, borderRadius: 14, color: '#fff', fontSize: 16, paddingVertical: 12, paddingHorizontal: 16 },
  button: { backgroundColor: gold, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 36, alignSelf: 'stretch', alignItems: 'center' },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '600' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingTop: 18, paddingBottom: 6 },
  addBtn: { borderColor: gold, borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 18 },
  addText: { color: gold, fontSize: 15 },
  list: { padding: 22, gap: 22 },
  group: { gap: 14 },
  month: { color: gold, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase' },
  card: { backgroundColor: '#0f0f0f', borderColor: '#262626', borderWidth: 1, borderRadius: 20, overflow: 'hidden', paddingBottom: 14, gap: 8 },
  photo: { width: '100%' },
  caption: { color: '#fff', fontSize: 17, lineHeight: 25, fontFamily: 'serif', paddingHorizontal: 16 },
  date: { color: '#8a8a8a', fontSize: 12, letterSpacing: 1, paddingHorizontal: 16 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center' },
  dialog: { margin: 24, backgroundColor: '#0f0f0f', borderColor: '#2f2f2f', borderWidth: 1, borderRadius: 24, padding: 22, gap: 14, alignItems: 'center' },
  dialogTitle: { color: '#fff', fontSize: 22, fontFamily: 'serif' },
  preview: { width: '100%', borderRadius: 14, maxHeight: 260 },
  later: { color: '#8a8a8a', fontSize: 14, padding: 6 },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerBody: { padding: 16, gap: 12, alignItems: 'center', paddingTop: 48 },
  fullPhoto: { width: '100%', borderRadius: 12 },
  viewerCaption: { color: '#fff', fontSize: 19, lineHeight: 28, fontFamily: 'serif', textAlign: 'center' },
  viewerBar: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, paddingBottom: 28 },
  close: { color: gold, fontSize: 17 },
  delete: { color: '#a05a5a', fontSize: 15 },
});
