import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Scratch from './Scratch';
import { addSpicy, markSeen, newestFirst, pickFor, sendQuote, toggleFav, useFavs, useSent, useSpicy } from './spicy';
import { notify, shortDate, dayOf } from './fmt';
import { otherOf } from './social';
import { C } from './theme';

const DAILY = 2;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// view: 'scratch' | 'inbox' | 'saved'
export default function SpicyScreen({ me, start = 'scratch', onClose }) {
  const other = otherOf(me);
  const spicy = useSpicy(true);
  const sent = useSent(true);
  const favs = useFavs(true);
  const [view, setView] = useState(start);
  const [text, setText] = useState(null);
  const [round, setRound] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sentNow, setSentNow] = useState(false);
  const [adding, setAdding] = useState(false);
  const [used, setUsed] = useState(null); // scratches finished today (null = loading)
  const inbox = newestFirst(sent.filter((x) => x.to === me));

  useEffect(() => {
    AsyncStorage.getItem(`spicy-count-${me}`).then((v) => {
      const c = v ? JSON.parse(v) : null;
      setUsed(c && c.day === today() ? c.n : 0);
    }).catch(() => setUsed(0));
  }, [me]);
  const onRevealed = () => {
    setRevealed(true);
    const n = (used || 0) + 1;
    setUsed(n);
    AsyncStorage.setItem(`spicy-count-${me}`, JSON.stringify({ day: today(), n })).catch(() => {});
  };
  const leftToday = used === null ? DAILY : Math.max(0, DAILY - used);

  useEffect(() => {
    if (text === null && spicy.length) setText(pickFor(spicy, me));
  }, [spicy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (view === 'inbox') markSeen(inbox); }, [view, sent.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const another = () => { setText(pickFor(spicy, me)); setRevealed(false); setSentNow(false); setRound((r) => r + 1); };
  const send = async () => {
    try { await sendQuote(text, me); setSentNow(true); } catch { notify("Couldn't send it. Check the internet and the rules."); }
  };
  const faved = (t) => favs.some((f) => f.text === t);
  const fav = (t) => toggleFav(t, me, favs).catch(() => notify("Couldn't save it."));

  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <View style={s.full}>
        <View style={s.tabs}>
          {[['scratch', 'Scratch'], ['inbox', `From ${other}${inbox.some((x) => !x.seenAt) ? ' •' : ''}`], ['saved', `★ Saved`]].map(([k, l]) => (
            <Pressable key={k} onPress={() => setView(k)} style={[s.tab, view === k && s.tabOn]}><Text style={[s.tabText, view === k && { color: '#000' }]}>{l}</Text></Pressable>
          ))}
        </View>

        {view === 'scratch' && (
          <View style={s.body}>
            {!spicy.length ? (
              <Text style={s.muted}>No quotes yet. Add some below.</Text>
            ) : used !== null && leftToday === 0 && !revealed ? (
              <Text style={s.done}>That's your two for today 😈{'\n'}Come back tomorrow, or check what {other} sent.</Text>
            ) : text ? (
              <>
                <Scratch key={`${text}-${round}`} text={text} onRevealed={onRevealed} />
                {!revealed ? (
                  <Text style={s.muted}>Scratch to reveal 😈 · {leftToday} left today</Text>
                ) : (
                  <View style={{ gap: 10, alignSelf: 'stretch' }}>
                    <Pressable style={[s.btn, sentNow && { opacity: 0.6 }]} onPress={send} disabled={sentNow}>
                      <Text style={s.btnText}>{sentNow ? `Sent to ${other} ✓` : `Send to ${other} ♥`}</Text>
                    </Pressable>
                    <View style={s.row2}>
                      <Pressable style={s.ghost} onPress={() => fav(text)}><Text style={s.ghostText}>{faved(text) ? '★ Saved' : '☆ Save'}</Text></Pressable>
                      {leftToday > 0 ? <Pressable style={s.ghost} onPress={another}><Text style={s.ghostText}>Scratch another</Text></Pressable> : <View style={[s.ghost, { opacity: 0.5 }]}><Text style={s.ghostText}>Back tomorrow</Text></View>}
                    </View>
                  </View>
                )}
              </>
            ) : null}
          </View>
        )}

        {view === 'inbox' && (
          <ScrollView contentContainerStyle={s.list}>
            {!inbox.length && <Text style={s.muted}>Nothing from {other} yet.</Text>}
            {inbox.map((x) => (
              <View key={x.id} style={s.item}>
                <Text style={s.itemText}>{x.text}</Text>
                <View style={s.itemRow}>
                  <Text style={s.meta}>{shortDate(dayOf(x.createdAt))}</Text>
                  <Pressable onPress={() => fav(x.text)}><Text style={s.star}>{faved(x.text) ? '★' : '☆'}</Text></Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
        )}

        {view === 'saved' && (
          <ScrollView contentContainerStyle={s.list}>
            {!favs.length && <Text style={s.muted}>Nothing saved yet. Tap ☆ on a quote you like.</Text>}
            {newestFirst(favs).map((x) => (
              <View key={x.id} style={s.item}>
                <Text style={s.itemText}>{x.text}</Text>
                <View style={s.itemRow}>
                  <Text style={s.meta}>saved by {x.by}</Text>
                  <Pressable onPress={() => fav(x.text)}><Text style={s.star}>★</Text></Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
        )}

        <Pressable onPress={() => setAdding(true)}><Text style={s.link}>+ Add quotes ({spicy.length})</Text></Pressable>
        <Pressable onPress={onClose}><Text style={s.close}>Close</Text></Pressable>
        {adding && <Add me={me} onClose={() => setAdding(false)} />}
      </View>
    </Modal>
  );
}

function Add({ me, onClose }) {
  const [text, setText] = useState('');
  const [who, setWho] = useState('both');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const n = await addSpicy(text, me, who);
      if (!n) { setBusy(false); return notify('Paste at least one quote, one per line.'); }
      onClose();
    } catch {
      setBusy(false);
      notify("Couldn't save. Check the internet and that the latest rules are published.");
    }
  };
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.sheet}>
          <Text style={s.sh}>Add quotes</Text>
          <Text style={s.muted}>One per line. A line like “## For him”, “## For her” or “## All” sets who the next ones are for.</Text>
          <View style={s.row2}>
            {[['Sami', 'For him'], ['Jiya', 'For her'], ['both', 'All']].map(([k, l]) => (
              <Pressable key={k} onPress={() => setWho(k)} style={[s.tab, who === k && s.tabOn]}><Text style={[s.tabText, who === k && { color: '#000' }]}>{l}</Text></Pressable>
            ))}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 300 }}>
            <TextInput style={s.input} value={text} onChangeText={setText} multiline placeholder="Paste your quotes here…" placeholderTextColor={C.dim} />
          </ScrollView>
          <Pressable style={s.btn} onPress={save} disabled={busy}><Text style={s.btnText}>{busy ? 'Saving…' : 'Save'}</Text></Pressable>
          <Pressable onPress={onClose}><Text style={s.close}>Cancel</Text></Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#08030a', padding: 20, paddingTop: 44, gap: 16 },
  tabs: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  tab: { borderColor: C.gold, borderWidth: 1, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 },
  tabOn: { backgroundColor: C.gold },
  tabText: { color: C.gold, fontSize: 13 },
  body: { flex: 1, justifyContent: 'center', gap: 18 },
  done: { color: '#fff', fontSize: 19, lineHeight: 29, fontFamily: 'serif', textAlign: 'center' },
  muted: { color: C.muted, textAlign: 'center', fontSize: 13 },
  btn: { backgroundColor: C.gold, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#000', fontSize: 16, fontWeight: '600' },
  row2: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  ghost: { flex: 1, borderColor: C.border, borderWidth: 1, borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  ghostText: { color: C.gold, fontSize: 14 },
  list: { gap: 12, paddingVertical: 8 },
  item: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  itemText: { color: '#fff', fontSize: 17, lineHeight: 25, fontFamily: 'serif' },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { color: C.muted, fontSize: 12 },
  star: { color: C.gold, fontSize: 24, paddingHorizontal: 6 },
  link: { color: C.gold, textAlign: 'center', padding: 4 },
  close: { color: C.muted, textAlign: 'center', padding: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(5,2,6,0.9)', justifyContent: 'center', padding: 22 },
  sheet: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 20, gap: 12 },
  sh: { color: '#fff', fontSize: 22, fontFamily: 'serif', textAlign: 'center' },
  input: { color: '#fff', borderColor: C.border, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 15, minHeight: 150, textAlignVertical: 'top' },
});
