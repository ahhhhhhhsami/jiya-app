import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { couple, fallbackQuotes } from './src/config';
import { daysTogether, daysToAnniversary, quoteOfTheDay } from './src/dates';
import { useContent } from './src/useContent';
import { checkForUpdate, downloadAndInstall } from './src/updater';
import MemoriesScreen from './src/MemoriesScreen';
import LettersScreen from './src/LettersScreen';
import SongsScreen from './src/SongsScreen';
import ChatScreen from './src/ChatScreen';
import { useChat } from './src/chat';
import SpicyScreen from './src/SpicyScreen';
import { useSent } from './src/spicy';
import { otherOf, sendPing, useIncomingPing, useMe } from './src/social';
import { timeAgo } from './src/fmt';
import { CallLayer, CallSheet } from './src/CallScreen';
import { useCall } from './src/call';
import { usePhones } from './src/phones';
import { enablePush, pushGranted, pushSupported, refreshPush } from './src/push';
import { km, mapsUrl, useLocations, useSharing } from './src/location';
import { setBackground, useBackground, useMembership } from './src/memories';
import { pickBackground } from './src/pickPhoto';
import { C } from './src/theme';

// Re-render when the app is reopened or the day changes.
function useNow() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 60000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return now;
}

// Checks for a newer APK when the app opens and whenever it comes back to the front.
function useUpdate() {
  const [update, setUpdate] = useState(null);
  const [later, setLater] = useState(false);
  const [state, setState] = useState('idle'); // idle | downloading | error

  useEffect(() => {
    const check = () => checkForUpdate().then((u) => u && setUpdate(u));
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);

  const install = async () => {
    setState('downloading');
    try {
      await downloadAndInstall();
      setState('idle');
    } catch {
      setState('error');
    }
  };
  return { visible: !!update && !later, state, install, dismiss: () => setLater(true) };
}

export default function App() {
  const now = useNow();
  const upd = useUpdate();
  const [tab, setTab] = useState('home');
  const member = useMembership();
  const unlocked = member.status === 'unlocked';
  const bg = useBackground(unlocked);
  const { me, choose } = useMe();
  const { ping, dismiss } = useIncomingPing(unlocked, me);
  const call = useCall(unlocked, me);
  const numbers = usePhones(unlocked && !!me);
  const [calling, setCalling] = useState(false);
  const [spicy, setSpicy] = useState(null); // null | 'scratch' | 'inbox'
  const sentAll = useSent(unlocked && !!me);
  const unseen = me ? sentAll.filter((x) => x.to === me && !x.seenAt).length : 0;
  const [pushState, setPushState] = useState('hidden'); // hidden | ask | on | blocked
  useEffect(() => {
    if (!unlocked || !me) return;
    (async () => {
      if (!(await pushSupported())) return setPushState('hidden');
      if (await pushGranted()) { setPushState('on'); refreshPush(me).catch(() => {}); } else setPushState('ask');
    })();
  }, [unlocked, me]);
  const turnOnPush = async () => {
    try { setPushState((await enablePush(me)) ? 'on' : 'blocked'); } catch { setPushState('blocked'); }
  };
  const chat = useChat(unlocked && !!me, me);
  const share = useSharing(unlocked, me);
  const locs = useLocations(unlocked && !!me);
  const [sent, setSent] = useState(0);
  const sendHeart = async () => {
    if (!me || sent) return;
    setSent(Date.now());
    setTimeout(() => setSent(0), 10000);
    try { await sendPing(me); } catch { setSent(0); }
  };
  const justSent = sent > 0;
  const [bgBusy, setBgBusy] = useState(false);
  const changeBackground = async () => {
    setBgBusy(true);
    try {
      const uri = await pickBackground();
      if (uri) await setBackground(uri);
    } catch {
      const msg = "Couldn't set the background. Try another photo, and check the internet.";
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Oops', msg);
    }
    setBgBusy(false);
  };
  const { quotes, settings, uid } = useContent();

  const list = [...fallbackQuotes, ...quotes];
  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const baseQuote = quoteOfTheDay(list, now);

  // One extra quote per day: remembered on this phone so it stays until tomorrow.
  const [extra, setExtra] = useState(null); // { day, text }
  useEffect(() => {
    AsyncStorage.getItem('extra-quote-v1').then((v) => v && setExtra(JSON.parse(v))).catch(() => {});
  }, []);
  const usedToday = extra?.day === dayKey;
  const another = () => {
    const options = list.filter((q) => q !== baseQuote);
    if (!options.length) return;
    const next = { day: dayKey, text: options[Math.floor(Math.random() * options.length)] };
    setExtra(next);
    AsyncStorage.setItem('extra-quote-v1', JSON.stringify(next)).catch(() => {});
  };

  const quote = settings.todayNote || (usedToday ? extra.text : baseQuote);
  const together = daysTogether(couple.anniversary, Number(settings.startYear) || couple.startYear, now);
  const left = daysToAnniversary(couple.anniversary, now);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <View style={s.root}>
        {bg ? <Image source={{ uri: bg }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: bg ? 'rgba(8,3,10,0.64)' : 'transparent' }]} />
      <SafeAreaView style={s.screen}>
        {unlocked && ping && (
          <Pressable style={s.banner} onPress={dismiss}>
            <Text style={s.bannerText}>💗 {ping.from} was thinking of you · {timeAgo(ping.at)}</Text>
            <Text style={s.bannerSub}>tap to dismiss</Text>
          </Pressable>
        )}
        {tab === 'memories' ? (
          <MemoriesScreen member={member} />
        ) : tab === 'chat' ? (
          <ChatScreen member={member} me={me} chat={chat} />
        ) : tab === 'songs' ? (
          <SongsScreen member={member} me={me} />
        ) : tab === 'letters' ? (
          <LettersScreen member={member} me={me} />
        ) : (
        <ScrollView contentContainerStyle={s.content}>
          {/* Long-press the title to see this phone's ID for the database rules */}
          <Pressable onLongPress={() => {
            const msg = uid ?? 'Firebase not connected yet';
            if (Platform.OS === 'web') window.alert('Phone ID: ' + msg);
            else Alert.alert('Phone ID', msg);
          }}>
            <Text style={s.title}>
              {couple.me} <Text style={s.heart}>♥</Text> {couple.her}
            </Text>
          </Pressable>
          <Text style={s.sub}>made only for {couple.fullName}</Text>

          <View style={s.card}>
            <Text style={s.label}>{settings.todayNote ? 'A note for you' : "Today's words for you"}</Text>
            <Text style={s.quote}>“{quote}”</Text>
            {!settings.todayNote &&
              (usedToday ? (
                <Text style={s.hint}>Come back tomorrow for a new one ♥</Text>
              ) : (
                <Pressable style={s.ghost} onPress={another}>
                  <Text style={s.ghostText}>Another one ♥</Text>
                </Pressable>
              ))}
          </View>

          {together !== null && (
            <View style={s.card}>
              <Text style={s.number}>{together}</Text>
              <Text style={s.label}>days together</Text>
            </View>
          )}

          <View style={s.card}>
            {left === 0 ? (
              <Text style={s.quote}>Happy Anniversary, {couple.her} ♥</Text>
            ) : (
              <>
                <Text style={s.number}>{left}</Text>
                <Text style={s.label}>{left === 1 ? 'day' : 'days'} until our anniversary · 27 August</Text>
              </>
            )}
          </View>

          {unlocked && me ? (
            <View style={s.card}>
              <Text style={s.label}>WHERE WE ARE</Text>
              {[otherOf(me), me].map((n) => {
                const p = locs[n];
                return (
                  <View key={n} style={{ alignItems: 'center', gap: 2 }}>
                    <Text style={s.who}>{n === me ? 'You' : n}</Text>
                    {p ? (
                      <Pressable onPress={() => Linking.openURL(mapsUrl(p))}>
                        <Text style={s.hint}>last seen {timeAgo(p.at?.seconds ?? Date.now() / 1000)} · open in Maps ›</Text>
                      </Pressable>
                    ) : (
                      <Text style={s.hint}>not shared yet</Text>
                    )}
                  </View>
                );
              })}
              {locs[me] && locs[otherOf(me)] ? <Text style={s.label}>{km(locs[me], locs[otherOf(me)]).toFixed(1)} km apart</Text> : null}
              <Pressable style={s.ghost} onPress={share.toggle}>
                <Text style={s.ghostText}>{share.on ? 'Sharing my location · turn off' : 'Share my location'}</Text>
              </Pressable>
              {share.msg ? <Text style={s.hint}>{share.msg}</Text> : null}
            </View>
          ) : null}

          {unlocked && me ? (
            <Pressable style={s.spicyBtn} onPress={() => setSpicy(unseen ? 'inbox' : 'scratch')}>
              <Text style={s.spicyBtnText}>{unseen ? `😈 ${unseen} new from ${otherOf(me)}` : '😈 Scratch a surprise'}</Text>
            </Pressable>
          ) : null}

          {unlocked && me ? (
            <Pressable style={s.callBtn} onPress={() => setCalling(true)}>
              <Text style={s.callBtnText}>Call {otherOf(me)}</Text>
            </Pressable>
          ) : null}
          {call.note ? <Text style={s.hint}>{call.note}</Text> : null}

          {unlocked && me ? (
            <Pressable style={s.heartBtn} onPress={sendHeart}>
              <Text style={s.heartBtnText}>{justSent ? 'Sent ♥' : `Thinking of ${otherOf(me)} ♥`}</Text>
            </Pressable>
          ) : null}

          {unlocked && me && (pushState === 'ask' || pushState === 'blocked') ? (
            <Pressable style={s.ghost} onPress={turnOnPush}>
              <Text style={s.ghostText}>{pushState === 'blocked' ? 'Notifications blocked · try again' : 'Turn on notifications ♥'}</Text>
            </Pressable>
          ) : null}

          {unlocked ? (
            <Pressable onPress={changeBackground} disabled={bgBusy} style={s.bgLink}>
              <Text style={s.bgLinkText}>{bgBusy ? 'Saving background…' : bg ? 'Change background' : 'Set a background photo'}</Text>
            </Pressable>
          ) : member.status === 'locked' ? (
            <Text style={s.bgLinkText}>Open Memories once to unlock our photos ♥</Text>
          ) : null}
          {unlocked && me ? (
            <Pressable onPress={() => choose(null)} style={s.bgLink}><Text style={s.bgLinkText}>This phone: {me} (change)</Text></Pressable>
          ) : null}
        </ScrollView>
        )}

        <View style={s.tabs}>
          {[['home', 'Home'], ['memories', 'Memories'], ['letters', 'Letters'], ['songs', 'Songs'], ['chat', 'Chat']].map(([k, label]) => (
            <Pressable key={k} style={s.tab} onPress={() => setTab(k)}>
              <Text style={[s.tabText, tab === k && s.tabOn]}>{label}{k === 'chat' && chat.unread && tab !== 'chat' ? ' •' : ''}</Text>
            </Pressable>
          ))}
        </View>

        {spicy && me ? <SpicyScreen me={me} start={spicy} onClose={() => setSpicy(null)} /> : null}
        {calling && me ? <CallSheet me={me} other={otherOf(me)} numbers={numbers} call={call} onClose={() => setCalling(false)} /> : null}
        {unlocked && me ? <CallLayer call={call} /> : null}

        <Modal visible={unlocked && me === null} transparent animationType="fade">
          <View style={s.overlay}>
            <View style={s.dialog}>
              <Text style={s.dialogTitle}>Who is this phone?</Text>
              {[couple.me, couple.her].map((n) => (
                <Pressable key={n} style={s.button} onPress={() => choose(n)}><Text style={s.buttonText}>{n}</Text></Pressable>
              ))}
            </View>
          </View>
        </Modal>

        <Modal visible={upd.visible} transparent animationType="fade" onRequestClose={upd.dismiss}>
          <View style={s.overlay}>
            <View style={s.dialog}>
              <Text style={s.dialogTitle}>New version available</Text>
              <Text style={s.dialogText}>
                {upd.state === 'error'
                  ? "Couldn't download the update. Please check your internet and try again."
                  : 'A new version of our app is ready, with fresh things for you.'}
              </Text>
              {upd.state === 'downloading' ? (
                <View style={s.row}>
                  <ActivityIndicator color={gold} />
                  <Text style={s.dialogText}>Downloading…</Text>
                </View>
              ) : (
                <>
                  <Pressable style={s.button} onPress={upd.install}>
                    <Text style={s.buttonText}>{upd.state === 'error' ? 'Try again' : 'Update now'}</Text>
                  </Pressable>
                  <Pressable onPress={upd.dismiss}>
                    <Text style={s.later}>Later</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const gold = C.gold;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 24, gap: 18, flexGrow: 1, justifyContent: 'center' },
  title: { color: '#fff', fontSize: 38, fontFamily: 'serif', textAlign: 'center' },
  who: { color: '#fff', fontSize: 17, fontFamily: 'serif' },
  heart: { color: C.rose },
  sub: { color: C.muted, textAlign: 'center', marginBottom: 12, letterSpacing: 1 },
  card: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 24, alignItems: 'center', gap: 10 },
  label: { color: C.muted, fontSize: 13, textAlign: 'center', letterSpacing: 1 },
  quote: { color: '#fff', fontSize: 23, lineHeight: 34, fontFamily: 'serif', textAlign: 'center' },
  number: { color: gold, fontSize: 56, fontFamily: 'serif' },
  ghost: { borderColor: gold, borderWidth: 1, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 26, marginTop: 6 },
  ghostText: { color: gold, fontSize: 15, letterSpacing: 0.5 },
  hint: { color: C.dim, fontSize: 13, marginTop: 6 },
  bgLink: { alignSelf: 'center', padding: 8 },
  bgLinkText: { color: C.dim, fontSize: 13, textAlign: 'center', letterSpacing: 0.5 },
  banner: { backgroundColor: C.wine, borderColor: C.rose, borderWidth: 1, margin: 12, borderRadius: 16, padding: 14, alignItems: 'center' },
  bannerText: { color: '#fff', fontSize: 16 },
  bannerSub: { color: C.muted, fontSize: 11, marginTop: 2 },
  spicyBtn: { backgroundColor: C.wine, borderColor: C.gold, borderWidth: 1, borderRadius: 999, paddingVertical: 16, alignItems: 'center' },
  spicyBtnText: { color: '#fff', fontSize: 17, letterSpacing: 0.5 },
  callBtn: { borderColor: C.gold, borderWidth: 1, borderRadius: 999, paddingVertical: 16, alignItems: 'center' },
  callBtnText: { color: C.gold, fontSize: 17, letterSpacing: 0.5 },
  heartBtn: { backgroundColor: C.wine, borderColor: C.rose, borderWidth: 1, borderRadius: 999, paddingVertical: 16, alignItems: 'center' },
  heartBtnText: { color: '#fff', fontSize: 17, letterSpacing: 0.5 },
  tabs: { flexDirection: 'row', borderTopColor: C.border, borderTopWidth: 1, backgroundColor: 'rgba(8,3,10,0.88)' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  tabText: { color: C.dim, fontSize: 14, letterSpacing: 1 },
  tabOn: { color: gold },
  overlay: { flex: 1, backgroundColor: 'rgba(5,2,6,0.85)', justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 24, padding: 26, gap: 16, alignItems: 'center' },
  dialogTitle: { color: '#fff', fontSize: 22, fontFamily: 'serif', textAlign: 'center' },
  dialogText: { color: C.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { backgroundColor: gold, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 36, alignSelf: 'stretch', alignItems: 'center' },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '600' },
  later: { color: C.muted, fontSize: 14, padding: 6 },
});
