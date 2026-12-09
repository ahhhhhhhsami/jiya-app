import { RTCPeerConnection, mediaDevices } from 'react-native-webrtc';

export { RTCPeerConnection };
export const getMedia = (video) => mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: 'user' } : false });
export const attachRemote = () => {}; // the phone plays remote audio by itself
export const stopStream = (s) => s && s.getTracks().forEach((t) => t.stop());
