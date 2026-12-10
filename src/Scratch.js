import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { C } from './theme';

const COLS = 14;
const ROWS = 9;

// A scratch-off card: drag a finger over the gold cover to reveal the text underneath.
export default function Scratch({ text, onRevealed, height = 240 }) {
  const [gone, setGone] = useState(() => new Set());
  const [done, setDone] = useState(false);
  const box = useRef({ w: 1, h: 1 });
  const cleared = useRef(new Set());
  const finished = useRef(false);

  const wipe = (x, y) => {
    const c = Math.floor((x / box.current.w) * COLS);
    const r = Math.floor((y / box.current.h) * ROWS);
    let changed = false;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const cc = c + dc;
        const rr = r + dr;
        if (cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS && !cleared.current.has(rr * COLS + cc)) {
          cleared.current.add(rr * COLS + cc);
          changed = true;
        }
      }
    }
    if (!changed) return;
    setGone(new Set(cleared.current));
    if (!finished.current && cleared.current.size >= COLS * ROWS * 0.5) {
      finished.current = true;
      setDone(true);
      onRevealed && onRevealed();
    }
  };

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => wipe(e.nativeEvent.locationX, e.nativeEvent.locationY),
    onPanResponderMove: (e) => wipe(e.nativeEvent.locationX, e.nativeEvent.locationY),
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[s.card, { height }]} onLayout={(e) => { box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}>
      <View style={s.under}><Text style={s.text}>{text}</Text></View>
      {!done && (
        <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
          <View pointerEvents="none" style={s.grid}>
            {Array.from({ length: COLS * ROWS }).map((_, i) => (
              <View key={i} style={[s.cell, gone.has(i) && { opacity: 0 }]} />
            ))}
          </View>
          <View pointerEvents="none" style={s.hintBox}><Text style={s.hint}>scratch here 😈</Text></View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', borderColor: C.border, borderWidth: 1, backgroundColor: C.solid, alignSelf: 'stretch' },
  under: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22 },
  text: { color: '#fff', fontSize: 21, lineHeight: 31, fontFamily: 'serif', textAlign: 'center' },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / COLS}%`, height: `${100 / ROWS}%`, backgroundColor: '#b8913f', borderColor: '#caa352', borderWidth: StyleSheet.hairlineWidth },
  hintBox: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  hint: { color: 'rgba(40,20,5,0.75)', fontSize: 18, letterSpacing: 2 },
});
