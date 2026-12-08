import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Gate } from './MemoriesScreen';
import { addLetter, markOpened, removeLetter, useLetters } from './social';
import { confirmAsk, dayOf, notify, shortDate, todayYmd, validDay } from './fmt';
import { C } from './theme';

const IDEAS = ['Open when you miss me', "Open when you're sad", "Open when you can't sleep", 'Open when you need a smile', "Open when you're angry at me", 'Open on our anniversary'];

export default function LettersScreen({ member, me }) {
  return <Gate member={member} what="Letters"><Letters me={me} /></Gate>;
}

function Letters({ me }) {
  const { letters } = useLetters(true);
  const [writing, setWriting] = useState(false);
  const [openId, setOpenId] = useState(null);
  const open = letters.find((l) => l.id === openId);
  const today = todayYmd();
  const locked = (l) => l.unlockAt && l.unlockAt > today;

  const tap = (l) => {
    if (locked(l)) return notify(`This one opens on ${shortDate(l.unlockAt)} ♥`);
    setOpenId(l.id);
    if (l.from !== me && !l.openedAt) markOpened(l.id).catch(() => {});
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.list}>
        <Text style={s.h}>Our words</Text>
        <Pressable style={s.write} onPress={() => setWriting(true)}>
          <Text style={s.writeText}>+ Write a letter</Text>
        </Pressable>
        {letters.length === 0 && <Text style={s.muted}>No letters yet. Write the first one ♥</Text>}
        {letters.map((l) => {
          const mine = l.from === me;
          const lock = locked(l);
          const isNew = !mine && !l.openedAt && !lock;
          return (
            <Pressable key={l.id} style={[s.env, isNew && s.envNew]} onPress={() => tap(l)}>
              <Text style={s.icon}>{lock ? '🔒' : l.openedAt ? '💌' : '✉️'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{l.title}</Text>
                <Text style={s.meta}>
                  from {l.from} · {shortDate(dayOf(l.createdAt))}
                  {lock ? ` · opens ${shortDate(l.unlockAt)}` : isNew ? ' · new' : l.openedAt && mine ? ' · opened ✓' : ''}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {writing && <Write me={me} onClose={() => setWriting(false)} />}

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpenId(null)}>
        <View style={s.overlay}>
          {open && (
            <View style={s.paper}>
              <ScrollView>
                <Text style={s.pTitle}>{open.title}</Text>
                <Text style={s.pBody}>{open.body}</Text>
                <Text style={s.pFrom}>— {open.from}</Text>
              </ScrollView>
              <View style={s.actions}>
                <Pressable onPress={() => setOpenId(null)}><Text style={s.close}>Close</Text></Pressable>
                {open.from === me && (
                  <Pressable onPress={() => confirmAsk('Delete this letter?', 'It will be gone for both of you.', () => { setOpenId(null); removeLetter(open.id).catch(() => notify("Couldn't delete it.")); })}>
                    <Text style={s.del}>Delete</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

function Write({ me, onClose }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [unlock, setUnlock] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!title.trim() || !body.trim()) return notify('Give it a title and write something ♥');
    if (unlock && (!validDay(unlock) || unlock <= todayYmd())) return notify('Unlock date should be a future day like 2027-08-27, or leave it empty.');
    setBusy(true);
    try {
      await addLetter({ title: title.trim().slice(0, 100), body: body.trim().slice(0, 3000), from: me, unlockAt: unlock || null });
      onClose();
    } catch {
      setBusy(false);
      notify("Couldn't send it. Check the internet and try again.");
    }
  };
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            <Text style={s.pTitle}>A new letter</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {IDEAS.map((t) => (
                <Pressable key={t} style={s.chip} onPress={() => setTitle(t)}><Text style={s.chipText}>{t}</Text></Pressable>
              ))}
            </ScrollView>
            <TextInput style={s.input} value={title} onChangeText={setTitle} placeholder="Open when…" placeholderTextColor={C.dim} maxLength={100} />
            <TextInput style={[s.input, { height: 170, textAlignVertical: 'top' }]} value={body} onChangeText={setBody} placeholder="Write from the heart…" placeholderTextColor={C.dim} multiline maxLength={3000} />
            <TextInput style={s.input} value={unlock} onChangeText={setUnlock} placeholder="Locked until (optional) YYYY-MM-DD" placeholderTextColor={C.dim} autoCapitalize="none" />
            <Pressable style={s.btn} onPress={send} disabled={busy}><Text style={s.btnText}>{busy ? 'Sending…' : 'Seal & send ♥'}</Text></Pressable>
            <Pressable onPress={onClose}><Text style={s.close}>Cancel</Text></Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  list: { padding: 22, gap: 12 },
  h: { color: '#fff', fontSize: 30, fontFamily: 'serif', textAlign: 'center', marginBottom: 4 },
  muted: { color: C.muted, textAlign: 'center', marginTop: 20 },
  write: { borderColor: C.gold, borderWidth: 1, borderRadius: 999, paddingVertical: 12, alignItems: 'center', marginBottom: 6 },
  writeText: { color: C.gold, fontSize: 15, letterSpacing: 0.5 },
  env: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 18, padding: 16 },
  envNew: { borderColor: C.rose },
  icon: { fontSize: 26 },
  title: { color: '#fff', fontSize: 17, fontFamily: 'serif' },
  meta: { color: C.muted, fontSize: 12, marginTop: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(5,2,6,0.88)', justifyContent: 'center', padding: 22 },
  paper: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 24, maxHeight: '85%' },
  pTitle: { color: C.gold, fontSize: 22, fontFamily: 'serif', textAlign: 'center', marginBottom: 14 },
  pBody: { color: '#fff', fontSize: 18, lineHeight: 28, fontFamily: 'serif' },
  pFrom: { color: C.rose, fontSize: 17, fontFamily: 'serif', textAlign: 'right', marginTop: 18 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  close: { color: C.muted, fontSize: 15, padding: 6, textAlign: 'center' },
  del: { color: C.rose, fontSize: 15, padding: 6 },
  sheet: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 20, maxHeight: '92%' },
  chip: { borderColor: C.border, borderWidth: 1, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12, marginRight: 8 },
  chipText: { color: C.muted, fontSize: 13 },
  input: { color: '#fff', borderColor: C.border, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 16 },
  btn: { backgroundColor: C.gold, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#000', fontSize: 16, fontWeight: '600' },
});
