export const RTCPeerConnection = typeof window !== 'undefined' ? window.RTCPeerConnection || window.webkitRTCPeerConnection : undefined;
export const getMic = () => navigator.mediaDevices.getUserMedia({ audio: true, video: false });
let el;
export const attachRemote = (stream) => {
  if (!el) {
    el = document.createElement('audio');
    el.autoplay = true;
    el.setAttribute('playsinline', '');
    document.body.appendChild(el);
  }
  el.srcObject = stream;
  el.play().catch(() => {});
};
export const stopStream = (s) => s && s.getTracks().forEach((t) => t.stop());
