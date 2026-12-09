import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Gate } from './MemoriesScreen';
import { dayOf, notify, shortDate } from './fmt';
import { searchSongs, sendSong, useSongs } from './songs';
import { C } from './theme';

export default function SongsScreen({ member, me }) {
  return <Gate member={member} what="Songs"><Songs me={me} /></Gate>;
}

const play = (url) => Linking.openURL(url).catch(() => notify("Couldn't open Spotify."));

function Cover({ uri, size }) {
  return uri ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 10 }} /> : <View style={{ width: size, height: size, borderRadius: 10, backgroundColor: C.wine, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: size / 2 }}>🎵</Text></View>;
}

function Songs({ me }) {
  const songs = useSongs(true);
  const [adding, setAdding] = useState(false);
  const latest = songs[0];
  const rest = songs.slice(1);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.list}>
        <Text style={s.h}>Our songs</Text>
        <Pressable style={s.write} onPress={() => setAdding(true)}><Text style={s.writeText}>+ Send a song</Text></Pressable>
        {!latest && <Text style={s.muted}>No songs yet. Send the first one ♥</Text>}
        {latest && (
          <View style={s.hero}>
            <Cover uri={latest.cover} size={170} />
            <Text style={s.title}>{latest.name}</Text>
            <Text style={s.meta}>{latest.artist}</Text>
            {latest.note ? <Text style={s.note}>“{latest.note}”</Text> : null}
            <Text style={s.meta}>from {latest.by} · {shortDate(dayOf(latest.createdAt))}</Text>
            <Pressable style={s.btn} onPress={() => play(latest.url)}><Text style={s.btnText}>▶ Play in Spotify</Text></Pressable>
          </View>
        )}
        {rest.length > 0 && <Text style={s.sec}>Earlier</Text>}
        {rest.map((x) => (
          <Pressable key={x.id} style={s.row} onPress={() => play(x.url)}>
            <Cover uri={x.cover} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={s.rt} numberOfLines={1}>{x.name}</Text>
              <Text style={s.meta} numberOfLines={1}>{x.artist} · from {x.by}</Text>
            </View>
            <Text style={s.playIcon}>▶</Text>
          </Pressable>
        ))}
        {songs.length > 0 && <Text style={s.meta}>We keep the last 20 ♥</Text>}
      </ScrollView>
      {adding && <Add me={me} onClose={() => setAdding(false)} />}
    </View>
  );
}

function Add({ me, onClose }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return undefined; }
    setBusy(true);
    const t = setTimeout(() => {
      searchSongs(q.trim()).then(setResults).catch((e) => { setResults([]); notify(`Couldn't search (${e.message || 'no connection'}).`); }).finally(() => setBusy(false));
    }, 450);
    return () => clearTimeout(t);
  }, [q]);

  const send = async () => {
    setSending(true);
    try { await sendSong(pick, note, me); onClose(); } catch { setSending(false); notify("Couldn't send it. Try again."); }
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.sheet}>
          {pick ? (
            <View style={{ gap: 12, alignItems: 'center' }}>
              <Cover uri={pick.cover} size={140} />
              <Text style={s.title}>{pick.name}</Text>
              <Text style={s.meta}>{pick.artist}</Text>
              <TextInput style={s.input} value={note} onChangeText={setNote} placeholder="A little note (optional)" placeholderTextColor={C.dim} maxLength={200} />
              <Pressable style={[s.btn, { alignSelf: 'stretch' }]} onPress={send} disabled={sending}><Text style={s.btnText}>{sending ? 'Sending…' : 'Send ♥'}</Text></Pressable>
              <Pressable onPress={() => setPick(null)}><Text style={s.close}>Back</Text></Pressable>
            </View>
          ) : (
            <View style={{ gap: 10, maxHeight: '100%' }}>
              <Text style={s.title}>Find a song</Text>
              <TextInput style={s.input} value={q} onChangeText={setQ} placeholder="Song or artist" placeholderTextColor={C.dim} autoFocus autoCorrect={false} />
              {busy && <ActivityIndicator color={C.gold} />}
              <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 360 }}>
                {results.map((t) => (
                  <Pressable key={t.id} style={s.row} onPress={() => setPick(t)}>
                    <Cover uri={t.cover} size={48} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rt} numberOfLines={1}>{t.name}</Text>
                      <Text style={s.meta} numberOfLines={1}>{t.artist}</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable onPress={onClose}><Text style={s.close}>Cancel</Text></Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  list: { padding: 22, gap: 12 },
  h: { color: '#fff', fontSize: 30, fontFamily: 'serif', textAlign: 'center', marginBottom: 4 },
  muted: { color: C.muted, textAlign: 'center', marginTop: 20 },
  write: { borderColor: C.gold, borderWidth: 1, borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  writeText: { color: C.gold, fontSize: 15, letterSpacing: 0.5 },
  hero: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 20, alignItems: 'center', gap: 8 },
  title: { color: '#fff', fontSize: 20, fontFamily: 'serif', textAlign: 'center' },
  meta: { color: C.muted, fontSize: 12, textAlign: 'center' },
  note: { color: '#fff', fontSize: 16, fontFamily: 'serif', textAlign: 'center', fontStyle: 'italic' },
  btn: { backgroundColor: C.gold, borderRadius: 999, paddingVertical: 13, paddingHorizontal: 30, alignItems: 'center', marginTop: 6 },
  btnText: { color: '#000', fontSize: 16, fontWeight: '600' },
  sec: { color: C.muted, letterSpacing: 1, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rt: { color: '#fff', fontSize: 15 },
  playIcon: { color: C.gold, fontSize: 16, padding: 6 },
  overlay: { flex: 1, backgroundColor: 'rgba(5,2,6,0.88)', justifyContent: 'center', padding: 22 },
  sheet: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 20, maxHeight: '92%' },
  input: { color: '#fff', borderColor: C.border, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 16, alignSelf: 'stretch' },
  close: { color: C.muted, textAlign: 'center', padding: 6 },
});
