import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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

const FILTERS = {
  none: { label: 'Normal', css: 'none', tint: null },
  warm: { label: 'Warm', css: 'sepia(0.3) saturate(1.3) brightness(1.05)', tint: 'rgba(255,160,60,0.18)' },
  rose: { label: 'Rose', css: 'saturate(1.2) hue-rotate(-12deg)', tint: 'rgba(217,79,124,0.22)' },
  noir: { label: 'Noir', css: 'grayscale(1) contrast(1.1)', tint: 'rgba(0,0,0,0.35)' },
  vintage: { label: 'Vintage', css: 'sepia(0.7) contrast(0.95)', tint: 'rgba(150,100,40,0.28)' },
};
const EMOJIS = ['❤️', '😘', '🥰', '😂', '🔥'];

function Floaty({ emoji }) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(y, { toValue: 1, duration: 2800, useNativeDriver: true }).start(); }, [y]);
  return (
    <Animated.Text style={[s.floaty, { opacity: y.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, -220] }) }] }]}>
      {emoji}
    </Animated.Text>
  );
}

export function CallLayer({ call }) {
  const [look, setLook] = useState('none');
  const f = FILTERS[look];
  const { phase, other, muted, secs, video, camOff } = call;
  const showVideo = video && phase === 'connected';
  return (
    <Modal visible={phase !== 'idle'} animationType="fade" onRequestClose={() => {}}>
      <View style={s.full}>
        {showVideo && (
          <>
            <VideoSurface stream={call.remote} css={f.css} style={StyleSheet.absoluteFill} />
            {Platform.OS !== 'web' && f.tint ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: f.tint }]} /> : null}
            {!camOff && <VideoSurface stream={call.local} mirror front style={s.pip} />}
          </>
        )}
        <View pointerEvents="none" style={s.floatBox}>{call.reactions.map((r) => <Floaty key={r.id} emoji={r.emoji} />)}</View>
        <Text style={s.name}>{other}</Text>
        <Text style={s.status}>
          {phase === 'calling' ? 'Calling…' : phase === 'incoming' ? (video ? 'is video calling you ♥' : 'is calling you ♥') : mmss(secs)}
        </Text>
        {phase === 'connected' && (
          <View style={s.bar}>
            {EMOJIS.map((e) => <Pressable key={e} onPress={() => call.sendReaction(e)}><Text style={s.emoji}>{e}</Text></Pressable>)}
          </View>
        )}
        {showVideo && (
          <View style={s.bar}>
            {Object.entries(FILTERS).map(([k, v]) => (
              <Pressable key={k} onPress={() => setLook(k)} style={[s.chip, look === k && s.chipOn]}><Text style={[s.chipText, look === k && { color: '#000' }]}>{v.label}</Text></Pressable>
            ))}
          </View>
        )}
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
  floatBox: { position: 'absolute', bottom: 290, left: 0, right: 0, alignItems: 'center', height: 240, justifyContent: 'flex-end', zIndex: 6 },
  floaty: { position: 'absolute', bottom: 0, fontSize: 44 },
  bar: { flexDirection: 'row', gap: 10, marginTop: 14, zIndex: 7, flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 12 },
  emoji: { fontSize: 32, padding: 4 },
  chip: { borderColor: C.gold, borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: 'rgba(8,3,10,0.6)' },
  chipOn: { backgroundColor: C.gold },
  chipText: { color: C.gold, fontSize: 13 },
  pip: { position: 'absolute', top: 50, right: 16, width: 110, height: 150, borderRadius: 14, overflow: 'hidden', zIndex: 5 },
  round: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  rt: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
