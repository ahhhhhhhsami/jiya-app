import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { couple, fallbackQuotes } from './src/config';
import { daysToAnniversary, quoteOfTheDay, togetherSince } from './src/dates';
import { useContent } from './src/useContent';
import { checkForUpdate, downloadAndInstall } from './src/updater';
import MemoriesScreen from './src/MemoriesScreen';
import LettersScreen from './src/LettersScreen';
import SongsScreen from './src/SongsScreen';
import ChatScreen from './src/ChatScreen';
import { useChat } from './src/chat';
import SpicyScreen from './src/SpicyScreen';
import TreatSheet, { MoodPicker } from './src/TreatSheet';
import { leftToday, money, moodOf, respondTreat, useMoods, useTreats } from './src/treat';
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
import SoundSheet from './src/SoundSheet';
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

const greeting = (d) => {
  const h = d.getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

function Tile({ icon, title, sub, onPress, badge }) {
  return (
    <Pressable style={({ pressed }) => [s.tile, pressed && { opacity: 0.8 }]} onPress={onPress}>
      <View style={s.tileIcon}>
        <Feather name={icon} size={20} color={C.gold} />
        {badge ? <View style={s.badge} /> : null}
      </View>
      <Text style={s.tileTitle} numberOfLines={1}>{title}</Text>
      <Text style={s.tileSub} numberOfLines={2}>{sub}</Text>
    </Pressable>
  );
}

function Row({ icon, title, sub, onPress, right }) {
  return (
    <Pressable style={s.setRow} onPress={onPress} disabled={!onPress}>
      <Feather name={icon} size={20} color={C.muted} />
      <View style={{ flex: 1 }}>
        <Text style={s.setTitle}>{title}</Text>
        {sub ? <Text style={s.hint}>{sub}</Text> : null}
      </View>
      {right || (onPress ? <Feather name="chevron-right" size={18} color={C.dim} /> : null)}
    </Pressable>
  );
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundsOpen, setSoundsOpen] = useState(false);
  const [treatOpen, setTreatOpen] = useState(false);
  const [moodOpen, setMoodOpen] = useState(null); // null | { title }
  const treats = useTreats(unlocked && !!me);
  const moods = useMoods(unlocked && !!me);
  const incoming = me ? treats.find((t) => t.to === me && t.status === 'pending') : null;
  const toConfirm = me ? treats.find((t) => t.from === me && t.status === 'sent') : null;
  const act = (t, status) => respondTreat(t, status, me).then(() => {
    if (status === 'received') setMoodOpen({ title: "Mood set to Happy 😊 — change it?" });
  }).catch(() => {
    const msg = "Couldn't update. Check the internet.";
    if (Platform.OS === 'web') window.alert(msg); else Alert.alert('Oops', msg);
  });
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
  const together = togetherSince(couple.together, now);
  const left = daysToAnniversary(couple.anniversary, now);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <View style={s.root}>
        {bg && tab === 'home' ? <Image source={{ uri: bg }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={Platform.OS === 'web' ? 0 : 8} /> : null}
        {bg && tab === 'home' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,10,13,0.84)' }]} /> : null}
      <SafeAreaView style={s.screen}>
        {unlocked && ping && (
          <Pressable style={s.banner} onPress={dismiss}>
            <View style={s.bannerIcon}><Feather name="heart" size={18} color={C.onAccent} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.bannerText}>{ping.from} was thinking of you</Text>
              <Text style={s.bannerSub}>{timeAgo(ping.at)} · tap to dismiss</Text>
            </View>
          </Pressable>
        )}
        {unlocked && me && incoming ? (
          <View style={s.alertCard}>
            <Text style={s.alertTitle}>{moodOf(incoming.mood).e} {incoming.from} would love a treat</Text>
            <Text style={s.bannerSub}>{money(incoming.amount)} · feeling {moodOf(incoming.mood).t.toLowerCase()}</Text>
            <View style={s.alertRow}>
              <Pressable style={[s.alertBtn, s.alertPrimary]} onPress={() => act(incoming, 'sent')}><Text style={s.alertPrimaryText}>I sent it</Text></Pressable>
              <Pressable style={s.alertBtn} onPress={() => act(incoming, 'declined')}><Text style={s.alertText}>Not now</Text></Pressable>
            </View>
          </View>
        ) : null}
        {unlocked && me && toConfirm ? (
          <View style={s.alertCard}>
            <Text style={s.alertTitle}>💸 {toConfirm.to} says {money(toConfirm.amount)} is on its way</Text>
            <Text style={s.bannerSub}>Did you get it?</Text>
            <View style={s.alertRow}>
              <Pressable style={[s.alertBtn, s.alertPrimary]} onPress={() => act(toConfirm, 'received')}><Text style={s.alertPrimaryText}>Received ✓</Text></Pressable>
            </View>
          </View>
        ) : null}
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
          <View style={s.header}>
            <Pressable
              style={{ flex: 1 }}
              onLongPress={() => {
                const msg = uid ?? 'Firebase not connected yet';
                if (Platform.OS === 'web') window.alert('Phone ID: ' + msg);
                else Alert.alert('Phone ID', msg);
              }}
            >
              <Text style={s.greet}>{me ? `${greeting(now)}, ${me}` : greeting(now)}</Text>
              <Text style={s.title}>{couple.me} <Text style={s.heart}>♥</Text> {couple.her}</Text>
            </Pressable>
            {unlocked ? (
              <Pressable style={s.iconBtn} onPress={() => setSettingsOpen(true)} hitSlop={8}>
                <Feather name="settings" size={20} color={C.muted} />
                {pushState === 'ask' ? <View style={s.dot} /> : null}
              </Pressable>
            ) : null}
          </View>

          <View style={s.card}>
            <Text style={s.eyebrow}>{settings.todayNote ? 'A NOTE FOR YOU' : "TODAY'S WORDS"}</Text>
            <Text style={s.quote}>“{quote}”</Text>
            {!settings.todayNote &&
              (usedToday ? (
                <Text style={s.hint}>Come back tomorrow for a new one</Text>
              ) : (
                <Pressable onPress={another} hitSlop={8}>
                  <Text style={s.linkText}>Another one ›</Text>
                </Pressable>
              ))}
          </View>

          {together && (
            <View style={[s.card, s.togetherCard]}>
              <Text style={s.statLabel}>Together since 17 March 2024 ♥</Text>
              <Text style={s.togetherNumber}>{together.days.toLocaleString()}</Text>
              <Text style={s.togetherDays}>days together</Text>
              <Text style={s.togetherSub}>
                {[
                  together.years ? `${together.years} ${together.years === 1 ? 'year' : 'years'}` : null,
                  together.months ? `${together.months} ${together.months === 1 ? 'month' : 'months'}` : null,
                  `${together.extra} ${together.extra === 1 ? 'day' : 'days'}`,
                ].filter(Boolean).join(' · ')}
              </Text>
              <View style={s.togetherLine} />
              <Text style={s.statLabel}>
                Day {together.next.toLocaleString()} is in {together.nextIn} {together.nextIn === 1 ? 'day' : 'days'}
              </Text>
            </View>
          )}

          <View style={s.statRow}>
            <View style={[s.card, s.stat]}>
              {left === 0 ? (
                <Text style={s.statLabel}>Happy Anniversary ♥</Text>
              ) : (
                <>
                  <Text style={s.number}>{left}</Text>
                  <Text style={s.statLabel}>{left === 1 ? 'day' : 'days'} to 27 Aug</Text>
                </>
              )}
            </View>
          </View>

          {unlocked && me ? (
            <>
              <View style={s.grid}>
                <Tile icon="phone" title={`Call ${otherOf(me)}`} sub="Phone, voice or video" onPress={() => setCalling(true)} />
                <Tile icon="heart" title={justSent ? 'Sent ✓' : 'Thinking of you'} sub={justSent ? `${otherOf(me)} will see it` : `Send ${otherOf(me)} a heart`} onPress={sendHeart} />
                <Tile icon="star" title="Scratch a surprise" sub={unseen ? `${unseen} new from ${otherOf(me)}` : 'Two cards a day'} badge={unseen} onPress={() => setSpicy(unseen ? 'inbox' : 'scratch')} />
                <Tile icon="gift" title="Treat me!" sub={`${leftToday(treats, me)} of 2 left today`} onPress={() => setTreatOpen(true)} />
                <Tile icon="map-pin" title="Share location" sub={share.on ? 'On · updates every 15 min' : 'Off'} onPress={share.toggle} />
              </View>
              {call.note ? <Text style={s.hint}>{call.note}</Text> : null}

              <View style={s.card}>
                <Text style={s.eyebrow}>MOODS</Text>
                {[otherOf(me), me].map((n) => {
                  const mo = moods[n] ? moodOf(moods[n].mood) : null;
                  return (
                    <Pressable key={n} style={s.person} onPress={n === me ? () => setMoodOpen({ title: 'How are you feeling?' }) : undefined}>
                      <View style={s.avatar}><Text style={{ fontSize: 20 }}>{mo ? mo.e : '·'}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.who}>{n === me ? 'You' : n}</Text>
                        <Text style={s.hint}>{mo ? `${mo.t} · ${timeAgo(moods[n].at?.seconds ?? Date.now() / 1000)}` : n === me ? 'Tap to set your mood' : 'Not set yet'}</Text>
                      </View>
                      {n === me ? <Feather name="edit-2" size={16} color={C.muted} /> : null}
                    </Pressable>
                  );
                })}
              </View>

              <View style={s.card}>
                <Text style={s.eyebrow}>WHERE WE ARE</Text>
                {[otherOf(me), me].map((n) => {
                  const p = locs[n];
                  return (
                    <Pressable key={n} style={s.person} disabled={!p} onPress={() => p && Linking.openURL(mapsUrl(p))}>
                      <View style={s.avatar}><Text style={s.avatarText}>{n[0]}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.who}>{n === me ? 'You' : n}</Text>
                        <Text style={s.hint}>{p ? `Last seen ${timeAgo(p.at?.seconds ?? Date.now() / 1000)}` : 'Not shared yet'}</Text>
                      </View>
                      {p ? <Feather name="external-link" size={16} color={C.muted} /> : null}
                    </Pressable>
                  );
                })}
                {locs[me] && locs[otherOf(me)] ? <Text style={s.distance}>{km(locs[me], locs[otherOf(me)]).toFixed(1)} km apart</Text> : null}
                {share.msg ? <Text style={s.hint}>{share.msg}</Text> : null}
              </View>
            </>
          ) : member.status === 'locked' ? (
            <Text style={s.hint}>Open Memories once to unlock everything ♥</Text>
          ) : null}
        </ScrollView>
        )}

        <View style={s.tabs}>
          {[['home', 'Home', 'home'], ['memories', 'Memories', 'image'], ['chat', 'Chat', 'message-circle'], ['letters', 'Letters', 'mail'], ['songs', 'Songs', 'music']].map(([k, label, icon]) => (
            <Pressable key={k} style={s.tab} onPress={() => setTab(k)}>
              <View>
                <Feather name={icon} size={22} color={tab === k ? C.gold : C.dim} />
                {k === 'chat' && chat.unread && tab !== 'chat' ? <View style={s.badge} /> : null}
              </View>
              <Text style={[s.tabText, tab === k && s.tabOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {me ? <SoundSheet visible={soundsOpen} me={me} onClose={() => setSoundsOpen(false)} /> : null}

        <Modal visible={settingsOpen} transparent animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
          <Pressable style={s.sheetBack} onPress={() => setSettingsOpen(false)}>
            <Pressable style={s.sheet} onPress={() => {}}>
              <Text style={s.sheetTitle}>Settings</Text>
              <Row icon="bell" title="Notifications" sub={pushState === 'on' ? 'On' : pushState === 'blocked' ? 'Blocked · tap to try again' : pushState === 'ask' ? 'Tap to turn on' : 'Not available here'} onPress={pushState === 'ask' || pushState === 'blocked' ? turnOnPush : undefined} />
              {Platform.OS === 'android' && me ? <Row icon="music" title="Notification sounds" sub="Pick tones for messages and calls" onPress={() => { setSettingsOpen(false); setSoundsOpen(true); }} /> : null}
              <Row icon="map-pin" title="Share my location" right={<Switch value={share.on} onValueChange={share.toggle} trackColor={{ true: C.wine }} thumbColor={share.on ? C.gold : '#888'} />} />
              <Row icon="image" title={bg ? 'Change background photo' : 'Set a background photo'} sub={bgBusy ? 'Saving…' : 'Shown softly on Home'} onPress={changeBackground} />
              <Row icon="smartphone" title={`This phone: ${me || '…'}`} sub="Tap to change" onPress={() => { setSettingsOpen(false); choose(null); }} />
              <Pressable onPress={() => setSettingsOpen(false)}><Text style={s.sheetClose}>Close</Text></Pressable>
            </Pressable>
          </Pressable>
        </Modal>

        {treatOpen && me ? <TreatSheet me={me} treats={treats} currentMood={moods[me]?.mood} onClose={() => setTreatOpen(false)} /> : null}
        {moodOpen && me ? <MoodPicker me={me} current={moods[me]?.mood} title={moodOpen.title} onClose={() => setMoodOpen(null)} /> : null}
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
  content: { padding: 20, gap: 14, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  greet: { color: C.muted, fontSize: 14 },
  title: { color: C.text, fontSize: 30, fontWeight: '700', marginTop: 2 },
  heart: { color: C.rose },
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.card, borderColor: C.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: C.gold },
  card: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 18, padding: 18, gap: 10 },
  eyebrow: { color: C.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  quote: { color: C.text, fontSize: 20, lineHeight: 30, fontWeight: '500' },
  linkText: { color: C.gold, fontSize: 14, fontWeight: '600' },
  hint: { color: C.dim, fontSize: 13 },
  togetherCard: { alignItems: 'center', gap: 4, paddingVertical: 20 },
  togetherNumber: { color: C.text, fontSize: 54, fontWeight: '700', letterSpacing: -1, marginTop: 4 },
  togetherDays: { color: C.gold, fontSize: 16, fontWeight: '600' },
  togetherSub: { color: C.text, fontSize: 15, marginTop: 4 },
  togetherLine: { height: 1, alignSelf: 'stretch', backgroundColor: C.border, marginVertical: 10 },
  statRow: { flexDirection: 'row', gap: 14 },
  stat: { flex: 1, gap: 2 },
  number: { color: C.text, fontSize: 34, fontWeight: '700' },
  statLabel: { color: C.muted, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  tile: { width: '47.8%', flexGrow: 1, backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: 18, padding: 16, gap: 4 },
  tileIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(238,92,136,0.14)', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  tileTitle: { color: C.text, fontSize: 15, fontWeight: '600' },
  tileSub: { color: C.muted, fontSize: 12 },
  badge: { position: 'absolute', top: -2, right: -2, width: 10, height: 10, borderRadius: 5, backgroundColor: C.gold, borderColor: C.card, borderWidth: 2 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.text, fontWeight: '700' },
  who: { color: C.text, fontSize: 15, fontWeight: '600' },
  distance: { color: C.muted, fontSize: 13, textAlign: 'center', paddingTop: 4, borderTopColor: C.border, borderTopWidth: 1 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderColor: C.gold, borderWidth: 1, margin: 14, marginBottom: 0, borderRadius: 16, padding: 12 },
  bannerIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  bannerText: { color: C.text, fontSize: 15, fontWeight: '600' },
  bannerSub: { color: C.muted, fontSize: 12, marginTop: 1 },
  alertCard: { backgroundColor: C.card, borderColor: C.gold, borderWidth: 1, margin: 14, marginBottom: 0, borderRadius: 16, padding: 14, gap: 6 },
  alertTitle: { color: C.text, fontSize: 15, fontWeight: '700' },
  alertRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  alertBtn: { flex: 1, borderColor: C.border, borderWidth: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  alertPrimary: { backgroundColor: C.gold, borderColor: C.gold },
  alertText: { color: C.muted, fontSize: 14 },
  alertPrimaryText: { color: C.onAccent, fontSize: 14, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderTopColor: C.border, borderTopWidth: 1, backgroundColor: '#0f0f13' },
  tab: { flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 8, gap: 3 },
  tabText: { color: C.dim, fontSize: 11, fontWeight: '500' },
  tabOn: { color: gold },
  sheetBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.solid, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28, gap: 4, borderColor: C.border, borderWidth: 1 },
  sheetTitle: { color: C.text, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  sheetClose: { color: C.muted, textAlign: 'center', padding: 12, marginTop: 4 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderTopColor: C.border, borderTopWidth: 1 },
  setTitle: { color: C.text, fontSize: 15 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: C.solid, borderColor: C.border, borderWidth: 1, borderRadius: 22, padding: 24, gap: 14, alignItems: 'center' },
  dialogTitle: { color: C.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  dialogText: { color: C.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { backgroundColor: C.gold, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 36, alignSelf: 'stretch', alignItems: 'center' },
  buttonText: { color: C.onAccent, fontSize: 16, fontWeight: '600' },
  later: { color: C.muted, fontSize: 14, padding: 6 },
});
