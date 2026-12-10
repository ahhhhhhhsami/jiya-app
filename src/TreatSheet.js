import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { notify } from './fmt';
import { MOODS, leftToday, money, moodOf, requestTreat, setMood, todaysRequests } from './treat';
import { otherOf } from './social';
import { C } from './theme';

const STATUS = { pending: 'Waiting…', sent: 'On its way — confirm below', received: 'Received ✓', declined: 'Maybe later' };

export function MoodPicker({ me, current, title = 'How are you feeling?', onClose }) {
  const pick = async (id) => {
    try { await setMood(me, id); onClose(); } catch { notify("Couldn't save your mood."); }
  };
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.back} onPress={onClose}>
        <Pressable style={s.sheet} onPress={() => {}}>
          <Text style={s.h}>{title}</Text>
          <View style={s.grid}>
            {MOODS.map((m) => (
              <Pressable key={m.id} style={[s.mood, current === m.id && s.moodOn]} onPress={() => pick(m.id)}>
                <Text style={s.moodE}>{m.e}</Text>
                <Text style={s.moodT}>{m.t}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={onClose}><Text style={s.close}>Close</Text></Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function TreatSheet({ me, treats, currentMood, onClose }) {
  const other = otherOf(me);
  const left = leftToday(treats, me);
  const [mood, setM] = useState(currentMood && currentMood !== 'happy' ? currentMood : 'sad');
  const [busy, setBusy] = useState(false);
  const mine = todaysRequests(treats, me);

  const ask = async () => {
    setBusy(true);
    try { await requestTreat(me, treats, mood); } catch (e) { notify(e.message === 'limit' ? "That's your two for today ♥" : "Couldn't send the request. Check the internet and the rules."); }
    setBusy(false);
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.back} onPress={onClose}>
        <Pressable style={s.sheet} onPress={() => {}}>
          <ScrollView contentContainerStyle={{ gap: 14 }}>
            <Text style={s.h}>Treat me! 🎁</Text>
            <Text style={s.sub}>Ask {other} for {money()}. You have {left} of 2 requests left today.</Text>
            <Text style={s.label}>HOW ARE YOU FEELING?</Text>
            <View style={s.grid}>
              {MOODS.map((m) => (
                <Pressable key={m.id} style={[s.mood, mood === m.id && s.moodOn]} onPress={() => setM(m.id)}>
                  <Text style={s.moodE}>{m.e}</Text>
                  <Text style={s.moodT}>{m.t}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={[s.btn, (!left || busy) && { opacity: 0.45 }]} onPress={ask} disabled={!left || busy}>
              <Text style={s.btnText}>{busy ? 'Sending…' : left ? `Ask ${other} for ${money()}` : 'Back tomorrow'}</Text>
            </Pressable>
            {mine.length > 0 && <Text style={s.label}>TODAY</Text>}
            {mine.map((t) => (
              <View key={t.id} style={s.item}>
                <Text style={s.itemE}>{moodOf(t.mood).e}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemT}>{money(t.amount)}</Text>
                  <Text style={s.itemS}>{STATUS[t.status]}</Text>
                </View>
              </View>
            ))}
            <Pressable onPress={onClose}><Text style={s.close}>Close</Text></Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.solid, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28, maxHeight: '90%', borderColor: C.border, borderWidth: 1 },
  h: { color: C.text, fontSize: 22, fontWeight: '700' },
  sub: { color: C.muted, fontSize: 14 },
  label: { color: C.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mood: { width: '18.5%', flexGrow: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: C.card, borderColor: C.border, borderWidth: 1 },
  moodOn: { borderColor: C.gold, backgroundColor: 'rgba(238,92,136,0.14)' },
  moodE: { fontSize: 26 },
  moodT: { color: C.muted, fontSize: 11, marginTop: 2 },
  btn: { backgroundColor: C.gold, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: C.onAccent, fontSize: 16, fontWeight: '600' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 14, padding: 12 },
  itemE: { fontSize: 26 },
  itemT: { color: C.text, fontSize: 15, fontWeight: '600' },
  itemS: { color: C.muted, fontSize: 12, marginTop: 2 },
  close: { color: C.muted, textAlign: 'center', padding: 8 },
});
