import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';
import { C } from './theme';

const COLS = 24;
const ROWS = 14;
const BRUSH = 46; // finger width in px

// Frosted-glass scratch card. The finger draws smooth, soft-edged strokes into a mask,
// so the glass wears away like real condensation instead of blocky squares.
export default function Scratch({ text, onRevealed, height = 240 }) {
  const [size, setSize] = useState(null);
  const [d, setD] = useState('');
  const [gone, setGone] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const path = useRef('');
  const last = useRef(null);
  const seen = useRef(new Set());
  const finished = useRef(false);
  const dims = useRef({ w: 1, h: 1 });

  const mark = (x, y) => {
    const { w, h } = dims.current;
    const rx = Math.ceil((BRUSH / 2 / w) * COLS);
    const ry = Math.ceil((BRUSH / 2 / h) * ROWS);
    const cx = Math.floor((x / w) * COLS);
    const cy = Math.floor((y / h) * ROWS);
    for (let dy = -ry; dy <= ry; dy += 1) {
      for (let dx = -rx; dx <= rx; dx += 1) {
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS) seen.current.add(gy * COLS + gx);
      }
    }
    if (!finished.current && seen.current.size >= COLS * ROWS * 0.55) {
      finished.current = true;
      Animated.timing(fade, { toValue: 0, duration: 450, useNativeDriver: true }).start(() => setGone(true));
      onRevealed && onRevealed();
    }
  };

  const start = (x, y) => {
    path.current += `M${x.toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)} `;
    last.current = { x, y };
    mark(x, y);
    setD(path.current);
  };
  const move = (x, y) => {
    const p = last.current;
    if (!p) return start(x, y);
    const mx = (p.x + x) / 2;
    const my = (p.y + y) / 2;
    path.current += `Q${p.x.toFixed(1)} ${p.y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)} `;
    last.current = { x, y };
    mark(x, y);
    setD(path.current);
  };

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => start(e.nativeEvent.locationX, e.nativeEvent.locationY),
    onPanResponderMove: (e) => move(e.nativeEvent.locationX, e.nativeEvent.locationY),
    onPanResponderRelease: () => { last.current = null; },
    onPanResponderTerminate: () => { last.current = null; },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const id = useMemo(() => `m${Math.random().toString(36).slice(2, 8)}`, []);
  const W = size?.w || 1;
  const H = size?.h || 1;

  return (
    <View
      style={[s.card, { height }]}
      onLayout={(e) => {
        const { width, height: h } = e.nativeEvent.layout;
        dims.current = { w: width, h };
        setSize({ w: width, h });
      }}
    >
      <View style={s.under}><Text style={s.text}>{text}</Text></View>
      {!gone && size && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} {...pan.panHandlers}>
          <Svg width={W} height={H} pointerEvents="none">
            <Defs>
              <LinearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#3b3b46" />
                <Stop offset="0.5" stopColor="#272730" />
                <Stop offset="1" stopColor="#34343f" />
              </LinearGradient>
              <LinearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#ffffff" stopOpacity="0.16" />
                <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </LinearGradient>
              <Mask id={`${id}m`} x="0" y="0" width={W} height={H}>
                <Rect x="0" y="0" width={W} height={H} fill="#fff" />
                {d ? (
                  <>
                    <Path d={d} stroke="#555" strokeWidth={BRUSH + 14} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    <Path d={d} stroke="#222" strokeWidth={BRUSH + 6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    <Path d={d} stroke="#000" strokeWidth={BRUSH} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  </>
                ) : null}
              </Mask>
            </Defs>
            <Rect x="0" y="0" width={W} height={H} fill={`url(#${id}g)`} mask={`url(#${id}m)`} />
            <Rect x={W * 0.12} y="-20" width={W * 0.3} height={H + 40} fill={`url(#${id}s)`} mask={`url(#${id}m)`} transform={`rotate(18 ${W / 2} ${H / 2})`} />
            <Circle cx={W * 0.82} cy={H * 0.2} r="2.2" fill="#fff" opacity="0.5" mask={`url(#${id}m)`} />
            <Circle cx={W * 0.2} cy={H * 0.75} r="1.6" fill="#fff" opacity="0.4" mask={`url(#${id}m)`} />
            <Circle cx={W * 0.6} cy={H * 0.55} r="1.4" fill="#fff" opacity="0.35" mask={`url(#${id}m)`} />
            <Rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="22" fill="none" stroke="#fff" strokeOpacity="0.16" mask={`url(#${id}m)`} />
          </Svg>
          {!d && (
            <View pointerEvents="none" style={s.hintBox}>
              <Text style={s.hintIcon}>✦</Text>
              <Text style={s.hint}>Wipe the glass</Text>
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', borderColor: C.border, borderWidth: 1, backgroundColor: C.solid, alignSelf: 'stretch' },
  under: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22 },
  text: { color: '#fff', fontSize: 21, lineHeight: 31, fontWeight: '500', textAlign: 'center' },
  hintBox: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 6 },
  hintIcon: { color: 'rgba(255,255,255,0.7)', fontSize: 22 },
  hint: { color: 'rgba(255,255,255,0.7)', fontSize: 15, letterSpacing: 1 },
});
