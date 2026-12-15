import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { Feather } from '@expo/vector-icons';
import { GROUPS } from './sounds';
import { loadSounds, saveSound } from './push';
import { notify } from './fmt';
import { C } from './theme';

// Pick the notification sound for messages and for calls, with a ▶ to listen first.
export default function SoundSheet({ visible, me, onClose }) {
  const [chosen, setChosen] = useState({ hearts: 'default', calls: 'default' });
  const player = useRef(null);
  useEffect(() => { if (visible) loadSounds().then(setChosen).catch(() => {}); }, [visible]);
  useEffect(() => () => { try { player.current?.remove(); } catch { /* already gone */ } }, []);

  const preview = (s) => {
    if (!s.src) return;
    try { player.current?.remove(); } catch { /* none yet */ }
    player.current = createAudioPlayer(s.src);
    player.current.play();
  };
  const pick = async (group, s) => {
    setChosen((c) => ({ ...c, [group]: s.id }));
    preview(s);
    try { await saveSound(me, group, s.id); } catch { notify("Saved on this phone, but couldn't update it online. Check the internet."); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.back} onPress={onClose}>
        <Pressable style={s.sheet} onPress={() => {}}>
          <Text style={s.title}>Notification sounds</Text>
          <ScrollView style={{ maxHeight: 520 }}>
            {Object.entries(GROUPS).map(([group, g]) => (
              <View key={group}>
                <Text style={s.sec}>{g.title}</Text>
                {g.sounds.map((x) => (
                  <Pressable key={x.id} style={s.row} onPress={() => pick(group, x)}>
                    <Feather name={chosen[group] === x.id ? 'check-circle' : 'circle'} size={20} color={chosen[group] === x.id ? C.gold : C.dim} />
                    <Text style={s.name}>{x.name}</Text>
                    {x.src ? <Pressable onPress={() => preview(x)} hitSlop={10}><Feather name="play" size={18} color={C.muted} /></Pressable> : null}
                  </Pressable>
                ))}
              </View>
            ))}
            <Text style={s.hint}>The sound plays when a notification arrives and the app is closed. If a sound doesn't change, turn the phone's notification volume up and try again.</Text>
          </ScrollView>
          <Pressable onPress={onClose}><Text style={s.close}>Done</Text></Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, gap: 8 },
  title: { color: C.text, fontSize: 18, fontWeight: '600', marginBottom: 4 },
  sec: { color: C.muted, fontSize: 12, letterSpacing: 1, marginTop: 12, marginBottom: 4, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomColor: C.border, borderBottomWidth: 1 },
  name: { flex: 1, color: C.text, fontSize: 16 },
  hint: { color: C.dim, fontSize: 12, marginTop: 14 },
  close: { color: C.gold, fontSize: 16, textAlign: 'center', padding: 12 },
});
