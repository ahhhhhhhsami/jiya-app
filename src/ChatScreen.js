import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
  const { send, markRead } = useChatActions(me, messages);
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
    try { await send(t); } catch { setText(t); notify("Couldn't send. Check the internet."); }
  };

  let lastDay = '';
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroller} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
        {!messages.length && <Text style={s.empty}>Say something sweet to {other} ♥</Text>}
        {messages.map((m) => {
          const mine = m.from === me;
          const day = dayLabel(m.createdAt);
          const header = day !== lastDay;
          lastDay = day;
          return (
            <View key={m.id}>
              {header && <Text style={s.day}>{day}</Text>}
              <View style={[s.row, mine ? s.rowMine : s.rowOther]}>
                <View style={[s.bubble, mine ? s.mine : s.theirs]}>
                  <Text style={s.text} selectable>{m.text}</Text>
                  <Text style={s.time}>{hm(m.createdAt)}</Text>
                </View>
              </View>
              {mine && lastMine && lastMine.id === m.id && (m.createdAt?.seconds ?? 0) <= otherSeen && <Text style={s.seen}>Seen ✓</Text>}
            </View>
          );
        })}
      </ScrollView>
      <View style={s.bar}>
        <TextInput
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
        <Pressable style={[s.send, !text.trim() && { opacity: 0.4 }]} onPress={go} disabled={!text.trim()}>
          <Text style={s.sendText}>➤</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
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
  sendText: { color: '#000', fontSize: 18 },
});
