import { RTCView } from 'react-native-webrtc';

export default function VideoSurface({ stream, mirror, style, front }) {
  if (!stream) return null;
  return <RTCView streamURL={stream.toURL()} objectFit="cover" mirror={!!mirror} zOrder={front ? 1 : 0} style={style} />;
}
