import { useCallback, useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import { doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { iceServers } from './config';
import { db, silentSignIn } from './firebase';
import { MOCK, emit, fake, subs } from './memories';
import { RTCPeerConnection, attachRemote, getMedia, stopStream } from './rtc';
import { otherOf } from './social';
import { notifyOther } from './notify';

const ref = () => doc(db, 'calls', 'live');
const RING_SECONDS = 45;

async function writeCall(data, replace) {
  if (MOCK) {
    fake.calls.live = replace ? { ...data, at: { seconds: Date.now() / 1000 } } : { ...fake.calls.live, ...data };
    return emit('calls');
  }
  await silentSignIn();
  if (replace) await setDoc(ref(), { ...data, at: serverTimestamp() });
  else await updateDoc(ref(), data);
}

const gathered = (pc) =>
  new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const done = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', done); resolve(); } };
    pc.addEventListener('icegatheringstatechange', done);
    setTimeout(resolve, 4000);
  });

// phase: idle | calling | incoming | connected
export function useCall(enabled, me) {
  const [phase, setPhase] = useState('idle');
  const [muted, setMuted] = useState(false);
  const [secs, setSecs] = useState(0);
  const [note, setNote] = useState('');
  const [video, setVideo] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [reactions, setReactions] = useState([]);
  const dc = useRef(null);
  const [local, setLocal] = useState(null);
  const [remote, setRemote] = useState(null);
  const other = me ? otherOf(me) : null;
  const phaseRef = useRef('idle');
  const pc = useRef(null);
  const stream = useRef(null);
  const offerRef = useRef(null);
  const answered = useRef(false);
  const ringTimer = useRef(null);

  const go = (p) => { phaseRef.current = p; setPhase(p); };

  const cleanup = useCallback((message = '') => {
    Vibration.cancel();
    clearTimeout(ringTimer.current);
    try { pc.current && pc.current.close(); } catch { /* already closed */ }
    pc.current = null;
    stopStream(stream.current);
    stream.current = null;
    offerRef.current = null;
    answered.current = false;
    try { dc.current && dc.current.close(); } catch { /* closed */ }
    dc.current = null;
    setReactions([]);
    setMuted(false);
    setCamOff(false);
    setVideo(false);
    setLocal(null);
    setRemote(null);
    setSecs(0);
    setNote(message);
    go('idle');
    if (message) setTimeout(() => setNote(''), 4000);
  }, []);

  const addReaction = useCallback((emoji) => {
    const r = { id: `${Date.now()}${Math.random()}`, emoji: String(emoji).slice(0, 4) };
    setReactions((x) => [...x.slice(-6), r]);
    setTimeout(() => setReactions((x) => x.filter((y) => y.id !== r.id)), 3000);
  }, []);

  const makePeer = useCallback(async (video, caller) => {
    if (MOCK) return null;
    stream.current = await getMedia(video);
    setLocal(stream.current);
    const p = new RTCPeerConnection({ iceServers });
    stream.current.getTracks().forEach((t) => p.addTrack(t, stream.current));
    p.addEventListener('track', (e) => {
      const r = e.streams && e.streams[0];
      if (!r) return;
      attachRemote(r);
      setRemote(r);
    });
    p.addEventListener('iceconnectionstatechange', () => {
      const st = p.iceConnectionState;
      if (st === 'connected' || st === 'completed') go('connected');
      if (st === 'failed') { writeCall({ state: 'ended' }).catch(() => {}); cleanup("The call couldn't connect. Try again, or use a phone call."); }
    });
    const wire = (ch) => {
      dc.current = ch;
      ch.addEventListener('message', (e) => addReaction(e.data));
    };
    if (caller) wire(p.createDataChannel('fx'));
    else p.addEventListener('datachannel', (e) => wire(e.channel));
    pc.current = p;
    return p;
  }, [cleanup, addReaction]);

  // Listen for calls to and from this phone.
  useEffect(() => {
    if (!enabled || !me) return undefined;
    const handle = async (d) => {
      if (!d || (d.from !== me && d.to !== me)) return;
      const age = Date.now() / 1000 - (d.at?.seconds ?? Date.now() / 1000);
      const ph = phaseRef.current;
      if (d.to === me && d.state === 'ringing' && ph === 'idle' && age < RING_SECONDS + 15) {
        offerRef.current = d.offer;
        setVideo(/m=video/.test(d.offer || ''));
        go('incoming');
        Vibration.vibrate([0, 800, 600], true);
        return;
      }
      if (d.from === me && d.state === 'accepted' && d.answer && ph === 'calling' && !answered.current) {
        answered.current = true;
        clearTimeout(ringTimer.current);
        Vibration.cancel();
        if (MOCK) return go('connected');
        try { await pc.current.setRemoteDescription(JSON.parse(d.answer)); } catch { cleanup("The call couldn't connect."); }
        return;
      }
      if (d.state === 'declined' && d.from === me && ph === 'calling') return cleanup(`${d.to} can't talk right now ♥`);
      if (d.state === 'ended' && ph !== 'idle') cleanup(ph === 'incoming' ? `Missed call from ${d.from}` : 'Call ended');
    };
    if (MOCK) {
      const f = () => handle(fake.calls.live);
      subs.calls.add(f);
      return () => subs.calls.delete(f);
    }
    return onSnapshot(ref(), (s) => handle(s.exists() ? s.data() : null), () => {});
  }, [enabled, me, cleanup]);

  // Call timer.
  useEffect(() => {
    if (phase !== 'connected') return undefined;
    const t = setInterval(() => setSecs((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const start = async (withVideo = false) => {
    if (!me || phaseRef.current !== 'idle') return;
    setNote('');
    try {
      setVideo(withVideo);
      go('calling');
      const p = await makePeer(withVideo, true);
      let offer = '';
      if (p) {
        await p.setLocalDescription(await p.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: withVideo }));
        await gathered(p);
        offer = JSON.stringify(p.localDescription);
      }
      await writeCall({ from: me, to: other, state: 'ringing', offer }, true);
      notifyOther('call', me);
      ringTimer.current = setTimeout(() => {
        writeCall({ state: 'ended' }).catch(() => {});
        cleanup(`${other} didn't pick up. Try a phone call?`);
      }, RING_SECONDS * 1000);
    } catch {
      cleanup("Couldn't start the call. Allow the microphone and check the internet.");
    }
  };

  const accept = async () => {
    if (phaseRef.current !== 'incoming') return;
    Vibration.cancel();
    try {
      const p = await makePeer(/m=video/.test(offerRef.current || ''), false);
      let answer = '';
      if (p) {
        await p.setRemoteDescription(JSON.parse(offerRef.current));
        await p.setLocalDescription(await p.createAnswer());
        await gathered(p);
        answer = JSON.stringify(p.localDescription);
      }
      await writeCall({ state: 'accepted', answer });
      if (MOCK) go('connected');
    } catch {
      writeCall({ state: 'ended' }).catch(() => {});
      cleanup("Couldn't answer. Allow the microphone and try again.");
    }
  };

  const decline = () => {
    writeCall({ state: 'declined' }).catch(() => {});
    cleanup();
  };
  const hangUp = () => {
    writeCall({ state: 'ended' }).catch(() => {});
    cleanup();
  };
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    stream.current && stream.current.getAudioTracks().forEach((t) => { t.enabled = !next; });
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    stream.current && stream.current.getVideoTracks().forEach((t) => { t.enabled = !next; });
  };
  const sendReaction = (emoji) => {
    addReaction(emoji);
    try { dc.current && dc.current.readyState === 'open' && dc.current.send(emoji); } catch { /* not open yet */ }
  };
  const flip = () => {
    const t = stream.current && stream.current.getVideoTracks()[0];
    if (t && t._switchCamera) t._switchCamera();
  };

  return { phase, other, muted, secs, note, video, camOff, local, remote, reactions, sendReaction, start, accept, decline, hangUp, toggleMute, toggleCam, flip };
}
