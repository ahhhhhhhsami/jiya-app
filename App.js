import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { couple, fallbackQuotes } from './src/config';
import { daysTogether, daysToAnniversary, quoteOfTheDay } from './src/dates';
import { useContent } from './src/useContent';
import { checkForUpdate, downloadAndInstall } from './src/updater';
import MemoriesScreen from './src/MemoriesScreen';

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
      <SafeAreaView style={s.screen}>
        {tab === 'memories' ? (
          <MemoriesScreen />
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
        </ScrollView>
        )}

        <View style={s.tabs}>
          {[['home', 'Home'], ['memories', 'Memories']].map(([k, label]) => (
            <Pressable key={k} style={s.tab} onPress={() => setTab(k)}>
              <Text style={[s.tabText, tab === k && s.tabOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>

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
    </SafeAreaProvider>
  );
}

const gold = '#d9b36c';
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  content: { padding: 24, gap: 18, flexGrow: 1, justifyContent: 'center' },
  title: { color: '#fff', fontSize: 38, fontFamily: 'serif', textAlign: 'center' },
  heart: { color: gold },
  sub: { color: '#8a8a8a', textAlign: 'center', marginBottom: 12, letterSpacing: 1 },
  card: { backgroundColor: '#0f0f0f', borderColor: '#262626', borderWidth: 1, borderRadius: 22, padding: 24, alignItems: 'center', gap: 10 },
  label: { color: '#9a9a9a', fontSize: 13, textAlign: 'center', letterSpacing: 1 },
  quote: { color: '#fff', fontSize: 23, lineHeight: 34, fontFamily: 'serif', textAlign: 'center' },
  number: { color: gold, fontSize: 56, fontFamily: 'serif' },
  tabs: { flexDirection: 'row', borderTopColor: '#1c1c1c', borderTopWidth: 1, backgroundColor: '#000' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  tabText: { color: '#6f6f6f', fontSize: 14, letterSpacing: 1 },
  tabOn: { color: gold },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: '#0f0f0f', borderColor: '#2f2f2f', borderWidth: 1, borderRadius: 24, padding: 26, gap: 16, alignItems: 'center' },
  dialogTitle: { color: '#fff', fontSize: 22, fontFamily: 'serif', textAlign: 'center' },
  dialogText: { color: '#b5b5b5', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { backgroundColor: gold, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 36, alignSelf: 'stretch', alignItems: 'center' },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '600' },
  ghost: { borderColor: gold, borderWidth: 1, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 26, marginTop: 6 },
  ghostText: { color: gold, fontSize: 15, letterSpacing: 0.5 },
  hint: { color: '#6f6f6f', fontSize: 13, marginTop: 6 },
  later: { color: '#8a8a8a', fontSize: 14, padding: 6 },
});
