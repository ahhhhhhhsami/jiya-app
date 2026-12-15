import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import { Feather } from '@expo/vector-icons';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { MOCK } from './memories';
import { STICKERS, audioSrc, fullUrl, pickAndUpload, stickerOf, thumbUrl, upload } from './chatMedia';
import { posterUrl, playUrl } from './video';
import { Gate } from './MemoriesScreen';
import { useChatActions } from './chat';
import { notify } from './fmt';
import { otherOf } from './social';
import { C } from './theme';

export default function ChatScreen({ member, me, chat }) {
  return <Gate member={member} what="Chat"><Chat me={me} chat={chat} /></Gate>;
}

const hm = (ts) => {
  const d = new Date((ts?.seconds ?? Date.now() / 1000) * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const dayLabel = (ts) => {
  const d = new Date((ts?.seconds ?? Date.now() / 1000) * 1000);
  const t = new Date();
  if (d.toDateString() === t.toDateString()) return 'Today';
  const y = new Date(t.getTime() - 86400000);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

function Chat({ me, chat }) {
  const other = otherOf(me);
  const { messages, seen } = chat;
  const { send, sendMedia, sendSticker, react, markRead } = useChatActions(me, messages);
  const [menu, setMenu] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const ys = useRef({});
  const input = useRef(null);
  const takeReply = () => {
    if (!replyTo) return {};
    const r = { reply: { id: replyTo.id, from: replyTo.from, text: previewOf(replyTo) } };
    setReplyTo(null);
    return r;
  };
  const startReply = (m) => { setMenu(null); setReplyTo(m); setTimeout(() => input.current?.focus(), 50); };
  const jumpTo = (id) => { const y = ys.current[id]; if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - 60), animated: true }); };
  const pickReaction = async (m, e) => { setMenu(null); try { await react(m.id, e); } catch { notify("Couldn't react. Check the internet."); } };
  const [sheet, setSheet] = useState(false);
  const [original, setOriginal] = useState(false);
  const [status, setStatus] = useState(null);
  const [view, setView] = useState(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [rec, setRec] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  const recTimer = useRef(null);
  const recStart = useRef(0);

  const stopTimer = () => { clearInterval(recTimer.current); recTimer.current = null; };
  const startRec = async () => {
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) return notify('Allow the microphone to send voice notes.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recStart.current = Date.now();
      setRecSecs(0);
      setRec(true);
      recTimer.current = setInterval(() => {
        const sec = Math.floor((Date.now() - recStart.current) / 1000);
        setRecSecs(sec);
        if (sec >= 300) finishRec(true);
      }, 250);
    } catch (e) {
      setRec(false);
      notify(`Couldn't start recording${e?.message ? `: ${e.message}` : ''}`);
    }
  };
  const cancelRec = async () => {
    stopTimer();
    setRec(false);
    try { await recorder.stop(); } catch { /* nothing recorded */ }
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  };
  const finishRec = async (send) => {
    stopTimer();
    const dur = Math.max(1, Math.round((Date.now() - recStart.current) / 1000));
    setRec(false);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!send) return;
      const uri = recorder.uri;
      if (!uri) throw new Error('nothing was recorded');
      if (dur < 1) return;
      setStatus({ i: 1, n: 1, pct: 0 });
      let url = uri;
      if (!MOCK) {
        const r = await upload({ uri, mimeType: 'audio/mp4', fileName: 'voice.m4a' }, 'video', (pct) => setStatus({ i: 1, n: 1, pct }));
        url = r.secure_url;
      }
      await sendMedia({ kind: 'audio', url, dur, ...takeReply() });
      setStatus(null);
    } catch (e) {
      setStatus(null);
      notify(`Couldn't send the voice note: ${e?.message || 'try again'}`);
    }
  };
  useEffect(() => stopTimer, []);
  const [text, setText] = useState('');
  const scroller = useRef(null);
  const otherSeen = seen[other]?.seconds ?? 0;
  const lastMine = [...messages].reverse().find((m) => m.from === me);

  useEffect(() => { markRead(); }, [messages.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setTimeout(() => scroller.current && scroller.current.scrollToEnd({ animated: true }), 60); }, [messages.length]);

  const go = async () => {
    const t = text;
    if (!t.trim()) return;
    setText('');
    try { await send(t, takeReply()); } catch { setText(t); notify("Couldn't send. Check the internet."); }
  };

  const attach = async () => {
    setSheet(false);
    try {
      const res = await pickAndUpload({ original, onStatus: setStatus });
      if (!res) return setStatus(null);
      const rp = takeReply();
      for (const it of res.items) await sendMedia({ ...it, ...rp });
      setStatus(null);
      if (res.skipped) notify(`${res.skipped} item${res.skipped > 1 ? 's' : ''} couldn't be sent${res.error ? `: ${res.error}` : '.'}`);
    } catch (e) {
      setStatus(null);
      notify(`Couldn't send: ${e.message || 'try again'}`);
    }
  };
  const sticker = async (id) => {
    setSheet(false);
    try { await sendSticker(id, takeReply()); } catch { notify("Couldn't send the sticker."); }
  };

  let lastDay = '';
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView ref={scroller} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
        {!messages.length && <Text style={s.empty}>Say something sweet to {other} ♥</Text>}
        {messages.map((m) => {
          const mine = m.from === me;
          const day = dayLabel(m.createdAt);
          const header = day !== lastDay;
          lastDay = day;
          return (
            <View key={m.id} onLayout={(e) => { ys.current[m.id] = e.nativeEvent.layout.y; }}>
              {header && <Text style={s.day}>{day}</Text>}
              <Msg m={m} mine={mine} me={me} hm={hm} onLong={() => setMenu(m)} onReply={() => startReply(m)} onView={() => setView(m)} onQuote={jumpTo} />
              {mine && lastMine && lastMine.id === m.id && (m.createdAt?.seconds ?? 0) <= otherSeen && <Text style={s.seen}>Seen ✓</Text>}
            </View>
          );
        })}
      </ScrollView>
      {status && (
        <View style={s.status}>
          <ActivityIndicator color={C.gold} />
          <Text style={s.statusText}>Sending {status.i} of {status.n}{status.pct ? ` · ${status.pct}%` : '…'}</Text>
        </View>
      )}
      {replyTo && !rec && (
        <View style={s.replyBar}>
          <View style={s.replyAccent} />
          <View style={{ flex: 1 }}>
            <Text style={s.replyWho}>Replying to {replyTo.from === me ? 'yourself' : replyTo.from}</Text>
            <Text style={s.replyText} numberOfLines={1}>{previewOf(replyTo)}</Text>
          </View>
          <Pressable onPress={() => setReplyTo(null)} hitSlop={10}><Feather name="x" size={18} color={C.muted} /></Pressable>
        </View>
      )}
      {rec ? (
        <View style={s.bar}>
          <Pressable style={s.recCancel} onPress={cancelRec}><Feather name="trash-2" size={20} color={C.muted} /></Pressable>
          <View style={s.recInfo}>
            <View style={s.recDot} />
            <Text style={s.recText}>{Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, '0')}</Text>
            <Text style={s.recHint}>Recording…</Text>
          </View>
          <Pressable style={s.send} onPress={() => finishRec(true)}><Feather name="send" size={18} color={C.onAccent} /></Pressable>
        </View>
      ) : (
        <View style={s.bar}>
          <Pressable style={s.plus} onPress={() => setSheet(true)} disabled={!!status}><Text style={s.plusText}>＋</Text></Pressable>
          <TextInput
            ref={input}
            style={s.input}
            value={text}
            onChangeText={setText}
            placeholder="Message…"
            placeholderTextColor={C.dim}
            multiline
            maxLength={2000}
            onKeyPress={(e) => {
              if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) { e.preventDefault(); go(); }
            }}
          />
          {text.trim() ? (
            <Pressable style={s.send} onPress={go}><Feather name="send" size={18} color={C.onAccent} /></Pressable>
          ) : (
            <Pressable style={s.send} onPress={startRec} disabled={!!status}><Feather name="mic" size={20} color={C.onAccent} /></Pressable>
          )}
        </View>
      )}
      <Modal transparent animationType="slide" visible={sheet} onRequestClose={() => setSheet(false)}>
        <Pressable style={s.overlay} onPress={() => setSheet(false)}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <Pressable style={s.pick} onPress={attach}><Text style={s.pickText}>🖼  Photos & videos</Text></Pressable>
            <View style={s.qrow}>
              {[[false, 'Optimized · faster'], [true, 'Original quality']].map(([v, l]) => (
                <Pressable key={l} onPress={() => setOriginal(v)} style={[s.chip, original === v && s.chipOn]}><Text style={[s.chipText, original === v && { color: C.onAccent }]}>{l}</Text></Pressable>
              ))}
            </View>
            <Text style={s.hint}>{original ? 'Sent as it is: bigger and slower, up to 10 MB per photo and 100 MB per video.' : 'Photos are shrunk before sending and videos stream in a lighter version. Looks great, loads fast.'}</Text>
            <Text style={s.sec}>Stickers</Text>
            <ScrollView style={{ maxHeight: 230 }} contentContainerStyle={s.grid}>
              {STICKERS.map((st) => (
                <Pressable key={st.id} style={s.cell} onPress={() => sticker(st.id)}>
                  <Text style={s.cellEmoji}>{st.e}</Text>
                  <Text style={s.cellText} numberOfLines={1}>{st.t}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal transparent animationType="fade" visible={!!menu} onRequestClose={() => setMenu(null)}>
        <Pressable style={s.menuOverlay} onPress={() => setMenu(null)}>
          {menu && (
            <Pressable style={s.menu} onPress={() => {}}>
              <View style={s.emojiRow}>
                {REACTIONS.map((e) => (
                  <Pressable key={e} onPress={() => pickReaction(menu, e)} style={[s.emojiBtn, menu.reactions?.[me] === e && s.emojiOn]}>
                    <Text style={s.emojiTxt}>{e}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable style={s.menuItem} onPress={() => startReply(menu)}>
                <Feather name="corner-up-left" size={18} color={C.text} /><Text style={s.menuText}>Reply</Text>
              </Pressable>
            </Pressable>
          )}
        </Pressable>
      </Modal>
      {view && <MediaViewer m={view} onClose={() => setView(null)} />}
    </KeyboardAvoidingView>
  );
}

const inlineCache = new Map();
// Shows a chat photo: from Cloudinary, or (url "img:<id>") from the compressed copy kept in Firestore.
function ChatImage({ m, thumb, contain, style }) {
  const inline = m.url.startsWith('img:');
  const [uri, setUri] = useState(() => (inline ? inlineCache.get(m.url) || null : null));
  useEffect(() => {
    if (!inline || uri) return;
    let live = true;
    getDoc(doc(db, 'chatImg', m.url.slice(4))).then((d) => {
      const u = d.exists() ? `data:image/jpeg;base64,${d.data().data}` : null;
      if (u) inlineCache.set(m.url, u);
      if (live) setUri(u);
    }).catch(() => {});
    return () => { live = false; };
  }, [m.url]); // eslint-disable-line react-hooks/exhaustive-deps
  const src = inline ? uri : m.kind === 'video' ? posterUrl(m.url) : thumb ? thumbUrl(m.url) : fullUrl(m.url, m.orig);
  if (!src) return <View style={[style, { backgroundColor: C.surface2 }]} />;
  return <Image source={{ uri: src }} style={style} resizeMode={contain ? 'contain' : 'cover'} />;
}

const REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '👍'];

const previewOf = (m) => {
  if (m.kind === 'sticker') { const st = stickerOf(m.text); return st ? `${st.e} ${st.t}` : 'Sticker'; }
  if (m.kind === 'image') return '📷 Photo';
  if (m.kind === 'video') return '🎥 Video';
  if (m.kind === 'audio') return '🎤 Voice note';
  return (m.text || '').slice(0, 120);
};

// Drag a message to the right to reply, like WhatsApp.
function Swipe({ children, onReply }) {
  const x = useRef(new Animated.Value(0)).current;
  const cb = useRef(onReply);
  cb.current = onReply;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dx > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderMove: (_, g) => x.setValue(Math.min(Math.max(g.dx, 0), 80)),
    onPanResponderRelease: (_, g) => {
      if (g.dx > 60) cb.current();
      Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
    },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: false }).start(),
  })).current;
  const op = x.interpolate({ inputRange: [0, 60], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View>
      <Animated.View style={[s.swipeIcon, { opacity: op }]}><Feather name="corner-up-left" size={18} color={C.muted} /></Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>{children}</Animated.View>
    </View>
  );
}

function Msg({ m, mine, me, hm, onLong, onReply, onView, onQuote }) {
  const rx = Object.values(m.reactions || {}).filter(Boolean);
  const uniq = [...new Set(rx)];
  let body;
  if (m.kind === 'sticker' && stickerOf(m.text)) {
    body = (
      <Pressable onLongPress={onLong} delayLongPress={300} style={[s.sticker, mine ? s.stickerMine : s.stickerTheirs]}>
        <Text style={s.stickerEmoji}>{stickerOf(m.text).e}</Text>
        <Text style={s.stickerText}>{stickerOf(m.text).t}</Text>
        <Text style={s.time}>{hm(m.createdAt)}</Text>
      </Pressable>
    );
  } else if (m.kind === 'audio') {
    body = (
      <Pressable onLongPress={onLong} delayLongPress={300} style={[s.bubble, s.voiceBubble, mine ? s.mine : s.theirs]}>
        <VoiceNote m={m} onLong={onLong} />
        <Text style={s.time}>{hm(m.createdAt)}</Text>
      </Pressable>
    );
  } else if (m.kind === 'image' || m.kind === 'video') {
    body = (
      <Pressable onPress={onView} onLongPress={onLong} delayLongPress={300} style={[s.media, mine ? s.mine : s.theirs]}>
        <ChatImage m={m} thumb style={[s.mediaImg, { aspectRatio: m.w && m.h ? Math.min(Math.max(m.w / m.h, 0.6), 1.8) : 1 }]} />
        {m.kind === 'video' && <View style={s.play}><Text style={s.playText}>▶</Text></View>}
        {m.orig && <Text style={s.origTag}>HD</Text>}
        <Text style={s.mediaTime}>{hm(m.createdAt)}</Text>
      </Pressable>
    );
  } else {
    body = (
      <Pressable onLongPress={onLong} delayLongPress={300} style={[s.bubble, mine ? s.mine : s.theirs]}>
        <Text style={s.text} selectable>{m.text}</Text>
        <Text style={s.time}>{hm(m.createdAt)}</Text>
      </Pressable>
    );
  }
  return (
    <Swipe onReply={onReply}>
      <View style={[s.row, mine ? s.rowMine : s.rowOther]}>
        <View style={{ maxWidth: '82%', alignItems: mine ? 'flex-end' : 'flex-start' }}>
          {m.reply && (
            <Pressable onPress={() => onQuote(m.reply.id)} style={[s.quote, mine ? s.quoteMine : s.quoteTheirs]}>
              <Text style={s.quoteWho} numberOfLines={1}>{m.reply.from === me ? 'You' : m.reply.from}</Text>
              <Text style={s.quoteText} numberOfLines={2}>{m.reply.text}</Text>
            </Pressable>
          )}
          {body}
          {uniq.length > 0 && (
            <Pressable onPress={onLong} style={s.rx}>
              <Text style={s.rxText}>{uniq.join('')}{rx.length > 1 && uniq.length === 1 ? ` ${rx.length}` : ''}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Swipe>
  );
}

const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

// Loads the audio only when first played, so a long chat doesn't open dozens of players.
function VoiceNote({ m, onLong }) {
  const [active, setActive] = useState(false);
  if (!active) {
    return (
      <Pressable style={s.voiceRow} onPress={() => setActive(true)} onLongPress={onLong} delayLongPress={300}>
        <View style={s.voiceBtn}><Feather name="play" size={18} color={C.onAccent} /></View>
        <View style={s.voiceTrack}><View style={s.voiceFill} /></View>
        <Text style={s.voiceTime}>{clock(m.dur || 0)}</Text>
      </Pressable>
    );
  }
  return <ActiveVoice m={m} onLong={onLong} />;
}

function ActiveVoice({ m, onLong }) {
  const player = useAudioPlayer(audioSrc(m.url));
  const st = useAudioPlayerStatus(player);
  const total = st.duration || m.dur || 0;
  const pct = total ? Math.min(1, st.currentTime / total) : 0;
  useEffect(() => { player.play(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.didJustFinish) player.seekTo(0).catch(() => {}); }, [st.didJustFinish]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => { if (st.playing) player.pause(); else player.play(); };
  return (
    <Pressable style={s.voiceRow} onPress={toggle} onLongPress={onLong} delayLongPress={300}>
      <View style={s.voiceBtn}><Feather name={st.playing ? 'pause' : 'play'} size={18} color={C.onAccent} /></View>
      <View style={s.voiceTrack}><View style={[s.voiceFill, { width: `${pct * 100}%` }]} /></View>
      <Text style={s.voiceTime}>{clock(st.playing || st.currentTime ? st.currentTime : total)}</Text>
    </Pressable>
  );
}

function Clip({ m }) {
  const player = useVideoPlayer(m.orig && /\.mp4$/i.test(m.url) ? m.url : playUrl(m.url), (p) => { p.loop = false; });
  return <VideoView player={player} style={{ width: '100%', aspectRatio: m.w && m.h ? m.w / m.h : 16 / 9, maxHeight: '80%' }} nativeControls contentFit="contain" />;
}

function MediaViewer({ m, onClose }) {
  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <View style={s.viewer}>
        {m.kind === 'video' ? <Clip m={m} /> : <ChatImage m={m} style={s.viewerImg} contain />}
        <Pressable onPress={onClose}><Text style={s.viewerClose}>Close</Text></Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  swipeIcon: { position: 'absolute', left: 8, top: 0, bottom: 0, justifyContent: 'center' },
  quote: { borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10, marginBottom: 3, borderLeftWidth: 3, borderLeftColor: C.gold, maxWidth: '100%' },
  quoteMine: { backgroundColor: 'rgba(142,43,78,0.45)' },
  quoteTheirs: { backgroundColor: C.surface2 },
  quoteWho: { color: C.gold, fontSize: 12, fontWeight: '600' },
  quoteText: { color: C.muted, fontSize: 13 },
  rx: { marginTop: -8, backgroundColor: C.surface2, borderColor: C.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2, zIndex: 2 },
  rxText: { fontSize: 14, color: C.text },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: 'rgba(8,3,10,0.9)', borderTopColor: C.border, borderTopWidth: 1 },
  replyAccent: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: C.gold },
  replyWho: { color: C.gold, fontSize: 12, fontWeight: '600' },
  replyText: { color: C.muted, fontSize: 13 },
  menuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  menu: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 10, gap: 6, minWidth: 260 },
  emojiRow: { flexDirection: 'row', justifyContent: 'space-between' },
  emojiBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  emojiOn: { backgroundColor: C.surface2, borderColor: C.gold, borderWidth: 1 },
  emojiTxt: { fontSize: 26 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderTopColor: C.border, borderTopWidth: 1 },
  menuText: { color: C.text, fontSize: 16 },
  voiceBubble: { minWidth: 220 },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  voiceBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  voiceTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  voiceFill: { height: 4, backgroundColor: '#fff', width: '0%' },
  voiceTime: { color: 'rgba(255,255,255,0.8)', fontSize: 12, minWidth: 34, textAlign: 'right' },
  recCancel: { width: 44, height: 44, borderRadius: 22, borderColor: C.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  recInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ff4d4d' },
  recText: { color: C.text, fontSize: 16, fontWeight: '600' },
  recHint: { color: C.muted, fontSize: 13 },
  sticker: { borderRadius: 22, paddingVertical: 10, paddingHorizontal: 18, alignItems: 'center', minWidth: 120 },
  stickerMine: { backgroundColor: C.wine, borderColor: C.gold, borderWidth: 1 },
  stickerTheirs: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1 },
  stickerEmoji: { fontSize: 64 },
  stickerText: { color: '#fff', fontSize: 14, marginTop: 2 },
  media: { width: 240, borderRadius: 16, overflow: 'hidden' },
  mediaImg: { width: '100%' },
  play: { position: 'absolute', top: '40%', alignSelf: 'center', width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  playText: { color: '#fff', fontSize: 20 },
  origTag: { position: 'absolute', top: 6, left: 6, color: C.onAccent, backgroundColor: C.gold, fontSize: 10, paddingHorizontal: 5, borderRadius: 4, overflow: 'hidden' },
  mediaTime: { position: 'absolute', bottom: 5, right: 8, color: '#fff', fontSize: 10, textShadowColor: '#000', textShadowRadius: 3 },
  status: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', padding: 8, backgroundColor: 'rgba(8,3,10,0.9)' },
  statusText: { color: C.gold, fontSize: 13 },
  plus: { width: 44, height: 44, borderRadius: 22, borderColor: C.gold, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  plusText: { color: C.gold, fontSize: 22, marginTop: -2 },
  overlay: { flex: 1, backgroundColor: 'rgba(5,2,6,0.7)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, gap: 12 },
  pick: { borderColor: C.gold, borderWidth: 1, borderRadius: 16, padding: 14, alignItems: 'center' },
  pickText: { color: C.gold, fontSize: 17 },
  qrow: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  chip: { borderColor: C.border, borderWidth: 1, borderRadius: 14, paddingVertical: 7, paddingHorizontal: 14 },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipText: { color: C.muted, fontSize: 13 },
  hint: { color: C.muted, fontSize: 12, textAlign: 'center' },
  sec: { color: C.muted, letterSpacing: 1, fontSize: 12, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  cell: { width: '23%', alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: C.card, borderColor: C.border, borderWidth: 1 },
  cellEmoji: { fontSize: 30 },
  cellText: { color: C.muted, fontSize: 10, marginTop: 2 },
  viewer: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 16 },
  viewerImg: { width: '100%', height: '85%' },
  viewerClose: { color: C.gold, fontSize: 16, padding: 10 },
  list: { padding: 14, paddingBottom: 8, gap: 6 },
  empty: { color: C.muted, textAlign: 'center', marginTop: 40 },
  day: { color: C.muted, fontSize: 12, textAlign: 'center', marginVertical: 10 },
  row: { flexDirection: 'row', marginVertical: 2 },
  rowMine: { justifyContent: 'flex-end' },
  rowOther: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '80%', borderRadius: 18, paddingVertical: 8, paddingHorizontal: 13 },
  mine: { backgroundColor: C.wine, borderBottomRightRadius: 5 },
  theirs: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderBottomLeftRadius: 5 },
  text: { color: '#fff', fontSize: 16, lineHeight: 22 },
  time: { color: 'rgba(255,255,255,0.5)', fontSize: 10, alignSelf: 'flex-end', marginTop: 2 },
  seen: { color: C.gold, fontSize: 11, textAlign: 'right', marginRight: 4 },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopColor: C.border, borderTopWidth: 1, backgroundColor: 'rgba(8,3,10,0.9)' },
  input: { flex: 1, color: '#fff', borderColor: C.border, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, maxHeight: 120 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: C.onAccent, fontSize: 18 },
});
