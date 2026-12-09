import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import VideoSurface from './VideoSurface';
import { notify } from './fmt';
import { savePhone } from './phones';
import { C } from './theme';

export function CallSheet({ me, other, numbers, call, onClose }) {
  const [mine, setMine] = useState('');
  const theirs = numbers[other];
  const dial = () => {
    if (!theirs) return notify(`${other} hasn't added a number yet.`);
    Linking.openURL(`tel:${theirs}`);
    onClose();
  };
  const app = () => { onClose(); call.start(false); };
  const vid = () => { onClose(); call.start(true); };
  const save = () => (mine.replace(/\D/g, '').length >= 7 ? savePhone(me, mine).catch(() => notify("Couldn't save the number.")) : notify('Type a full number with country code, like +92300…'));
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={s.sheet}>
          <Text style={s.h}>Call {other}</Text>
          <Pressable style={s.btn} onPress={dial}>
            <Text style={s.btnText}>📞  Phone call</Text>
            <Text style={s.sub}>{theirs ? 'Opens the dialer' : `${other} hasn't added a number yet`}</Text>
          </Pressable>
          <Pressable style={s.btn} onPress={app}>
            <Text style={s.btnText}>🎙  App call</Text>
            <Text style={s.sub}>Free, over the internet · {other} needs the app open</Text>
          </Pressable>
          <Pressable style={s.btn} onPress={vid}>
            <Text style={s.btnText}>🎥  Video call</Text>
            <Text style={s.sub}>Free, over the internet · {other} needs the app open</Text>
          </Pressable>
          {!numbers[me] && (
            <View style={{ gap: 8 }}>
              <Text style={s.sub}>Add your own number so {other} can dial you:</Text>
              <TextInput style={s.input} value={mine} onChangeText={setMine} placeholder="+92 300 1234567" placeholderTextColor={C.dim} keyboardType="phone-pad" />
              <Pressable onPress={save}><Text style={s.link}>Save my number</Text></Pressable>
            </View>
          )}
          <Pressable onPress={onClose}><Text style={s.close}>Cancel</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const mmss = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

export function CallLayer({ call }) {
  const { phase, other, muted, secs, video, camOff } = call;
  const showVideo = video && phase === 'connected';
  return (
    <Modal visible={phase !== 'idle'} animationType="fade" onRequestClose={() => {}}>
      <View style={s.full}>
        {showVideo && (
          <>
            <VideoSurface stream={call.remote} style={StyleSheet.absoluteFill} />
            {!camOff && <VideoSurface stream={call.local} mirror front style={s.pip} />}
          </>
        )}
        <Text style={s.name}>{other}</Text>
        <Text style={s.status}>
          {phase === 'calling' ? 'Calling…' : phase === 'incoming' ? (video ? 'is video calling you ♥' : 'is calling you ♥') : mmss(secs)}
        </Text>
        <View style={s.row}>
          {phase === 'incoming' ? (
            <>
              <Pressable style={[s.round, { backgroundColor: '#b3263e' }]} onPress={call.decline}><Text style={s.rt}>Decline</Text></Pressable>
              <Pressable style={[s.round, { backgroundColor: '#2e9d57' }]} onPress={call.accept}><Text style={s.rt}>Answer</Text></Pressable>
            </>
          ) : (
            <>
              {showVideo && (
                <Pressable style={[s.round, { backgroundColor: camOff ? C.gold : '#2a2030' }]} onPress={call.toggleCam}>
                  <Text style={[s.rt, camOff && { color: '#000' }]}>{camOff ? 'Cam on' : 'Cam off'}</Text>
                </Pressable>
              )}
              {phase === 'connected' && (
                <Pressable style={[s.round, { backgroundColor: muted ? C.gold : '#2a2030' }]} onPress={call.toggleMute}>
                  <Text style={[s.rt, muted && { color: '#000' }]}>{muted ? 'Unmute' : 'Mute'}</Text>
                </Pressable>
              )}
              <Pressable style={[s.round, { backgroundColor: '#b3263e' }]} onPress={call.hangUp}><Text style={s.rt}>End</Text></Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(5,2,6,0.88)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 24, padding: 22, gap: 14 },
  h: { color: '#fff', fontSize: 24, fontFamily: 'serif', textAlign: 'center' },
  btn: { borderColor: C.gold, borderWidth: 1, borderRadius: 18, padding: 16, gap: 4, alignItems: 'center' },
  btnText: { color: C.gold, fontSize: 18 },
  sub: { color: C.muted, fontSize: 12, textAlign: 'center' },
  input: { color: '#fff', borderColor: C.border, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 16 },
  link: { color: C.gold, textAlign: 'center', padding: 4 },
  close: { color: C.muted, textAlign: 'center', padding: 6 },
  full: { flex: 1, backgroundColor: '#08030a', alignItems: 'center', justifyContent: 'center', gap: 14 },
  name: { color: '#fff', fontSize: 44, fontFamily: 'serif' },
  status: { color: C.gold, fontSize: 20, letterSpacing: 1 },
  row: { flexDirection: 'row', gap: 18, marginTop: 60 },
  pip: { position: 'absolute', top: 50, right: 16, width: 110, height: 150, borderRadius: 14, overflow: 'hidden', zIndex: 5 },
  round: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  rt: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
