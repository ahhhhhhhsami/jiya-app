import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

export default function VideoSurface({ stream, mirror, style, css }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream || null;
  }, [stream]);
  return (
    <View style={style}>
      <video ref={ref} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: mirror ? 'scaleX(-1)' : 'none', filter: css || 'none' }} />
    </View>
  );
}
