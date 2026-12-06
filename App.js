import { useEffect, useState } from 'react';
import { Alert, AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { couple, fallbackQuotes } from './src/config';
import { daysTogether, daysToAnniversary, quoteOfTheDay } from './src/dates';
import { useContent } from './src/useContent';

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

export default function App() {
  const now = useNow();
  const { quotes, settings, uid } = useContent();

  const quote = settings.todayNote || quoteOfTheDay(quotes.length ? quotes : fallbackQuotes, now);
  const together = daysTogether(couple.anniversary, Number(settings.startYear) || couple.startYear, now);
  const left = daysToAnniversary(couple.anniversary, now);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={s.screen}>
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
});
