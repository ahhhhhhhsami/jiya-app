// Sends push notifications for Jiya's app. Runs on the same Cloudflare Worker as the website.
// Needs the secret FCM_SERVICE_ACCOUNT (Firebase service-account JSON).

const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type' } });

async function verifyIdToken(token, projectId) {
  const [h, p, sig] = token.split('.');
  const header = JSON.parse(new TextDecoder().decode(fromB64url(h)));
  const payload = JSON.parse(new TextDecoder().decode(fromB64url(p)));
  const now = Date.now() / 1000;
  if (payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}` || payload.exp < now || !payload.sub) throw new Error('bad token');
  const jwks = await (await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { cf: { cacheTtl: 3600 } })).json();
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('unknown key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(sig), enc.encode(`${h}.${p}`));
  if (!ok) throw new Error('bad signature');
  return payload.sub;
}

async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify({
    iss: sa.client_email, sub: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
  })));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${head}.${body}`)));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${head}.${body}.${sig}`,
  });
  return (await r.json()).access_token;
}

const TEXT = {
  call: (from) => ({ title: `📞 ${from} is calling`, body: 'Open the app to answer ♥', channel: 'calls' }),
  heart: (from) => ({ title: `💗 ${from} is thinking of you`, body: 'Just a little heart for you', channel: 'hearts' }),
  song: (from) => ({ title: `🎵 ${from} sent you a song`, body: 'Open our app to listen ♥', channel: 'hearts' }),
  spicy: (from) => ({ title: `😈 ${from} sent you something`, body: 'Open our app ♥', channel: 'hearts' }),
  chat: (from) => ({ title: `💬 ${from}`, body: 'New message ♥', channel: 'hearts' }),
  react: (from) => ({ title: `💬 ${from}`, body: 'Reacted to your message ♥', channel: 'hearts' }),
  treat: (from) => ({ title: `🎁 ${from} wants a treat`, body: 'Rs 1,000 · open the app', channel: 'hearts' }),
  treatsent: (from) => ({ title: `💸 ${from} sent your treat`, body: 'Tap to confirm you got it', channel: 'hearts' }),
  treatok: (from) => ({ title: `😊 ${from} got it`, body: 'Treat received, thank you ♥', channel: 'hearts' }),
  letter: (from) => ({ title: `💌 A new letter from ${from}`, body: 'Open our app to read it', channel: 'hearts' }),
};

async function handleNotify(request, env) {
  const sa = JSON.parse(env.FCM_SERVICE_ACCOUNT);
  const pid = sa.project_id;
  const auth = request.headers.get('authorization') || '';
  const uid = await verifyIdToken(auth.replace(/^Bearer /, ''), pid);
  const { kind, from } = await request.json();
  if (!TEXT[kind] || !['Sami', 'Jiya'].includes(from)) return json({ error: 'bad request' }, 400);
  const target = from === 'Sami' ? 'Jiya' : 'Sami';

  const at = await accessToken(sa);
  const fs = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents`;
  const H = { authorization: `Bearer ${at}` };
  const member = await fetch(`${fs}/members/${uid}`, { headers: H });
  if (!member.ok) return json({ error: 'not a member' }, 403);

  const t = await fetch(`${fs}/tokens/${target}`, { headers: H });
  if (!t.ok) return json({ sent: 0 });
  const f = (await t.json()).fields || {};
  const msg = TEXT[kind](from);
  // Receiver's chosen sound: each sound has its own Android channel, named <channel>_<sound>.
  const pick = (kind === 'call' ? f.cs : f.hs)?.stringValue;
  if (pick && /^[a-z]{2,12}$/.test(pick) && pick !== 'default') msg.channel = `${msg.channel === 'calls' ? 'calls' : 'hearts'}_${pick}`;
  const url = new URL(request.url).origin;
  const sends = [];
  if (f.android?.stringValue) {
    sends.push({ token: f.android.stringValue, notification: { title: msg.title, body: msg.body },
      android: { priority: 'HIGH', ttl: kind === 'call' ? '45s' : '86400s', notification: { channel_id: msg.channel, sound: 'default' } } });
  }
  if (f.web?.stringValue) {
    // Data-only: the service worker shows the notification itself, which is what iOS needs when the app is closed.
    sends.push({ token: f.web.stringValue, data: { title: msg.title, body: msg.body, url, tag: kind },
      webpush: { headers: { Urgency: 'high', TTL: kind === 'call' ? '45' : '86400' } } });
  }
  const results = await Promise.all(sends.map((m) =>
    fetch(`https://fcm.googleapis.com/v1/projects/${pid}/messages:send`, {
      method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ message: m }),
    }).then(async (r) => (r.ok ? 'ok' : `${r.status} ${(await r.text()).slice(0, 160)}`))));
  return json({ sent: results.filter((x) => x === 'ok').length, failed: results.filter((x) => x !== 'ok') });
}

async function handleSpotify(request, env) {
  const sa = JSON.parse(env.FCM_SERVICE_ACCOUNT);
  const uid = await verifyIdToken((request.headers.get('authorization') || '').replace(/^Bearer /, ''), sa.project_id);
  const at = await accessToken(sa);
  const m = await fetch(`https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/members/${uid}`, { headers: { authorization: `Bearer ${at}` } });
  if (!m.ok) return json({ error: 'not a member' }, 403);
  const q = (new URL(request.url).searchParams.get('q') || '').slice(0, 100).trim();
  if (!q) return json({ tracks: [] });
  const why = [];
  const spotify = async () => {
    if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return null;
    const tr = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}` },
      body: 'grant_type=client_credentials',
    });
    const token = (await tr.json().catch(() => ({}))).access_token;
    if (!token) { why.push(`spotify login ${tr.status}`); return null; }
    const r = await fetch(`https://api.spotify.com/v1/search?type=track&limit=10&q=${encodeURIComponent(q)}`, { headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) { why.push(`spotify search ${r.status}`); return null; }
    const d = await r.json();
    return (d.tracks?.items || []).map((t) => ({
      id: t.id, name: t.name, artist: t.artists.map((x) => x.name).join(', '),
      cover: (t.album.images[1] || t.album.images[0] || {}).url || '', url: t.external_urls.spotify,
    }));
  };
  // Fallback when Spotify refuses the developer key: Apple's free catalog for names and covers, Spotify search for playing.
  const itunes = async () => {
    const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=10&term=${encodeURIComponent(q)}`);
    if (!r.ok) { why.push(`apple ${r.status}`); return null; }
    const d = await r.json();
    return (d.results || []).map((t) => ({
      id: String(t.trackId), name: t.trackName, artist: t.artistName,
      cover: (t.artworkUrl100 || '').replace('100x100', '300x300'),
      url: `https://open.spotify.com/search/${encodeURIComponent(`${t.trackName} ${t.artistName}`)}`,
    }));
  };
  const deezer = async () => {
    const r = await fetch(`https://api.deezer.com/search?limit=10&q=${encodeURIComponent(q)}`);
    if (!r.ok) { why.push(`deezer ${r.status}`); return null; }
    const d = await r.json();
    if (!d.data) { why.push('deezer empty'); return null; }
    return d.data.map((t) => ({
      id: String(t.id), name: t.title, artist: t.artist?.name || '',
      cover: t.album?.cover_medium || '',
      url: `https://open.spotify.com/search/${encodeURIComponent(`${t.title} ${t.artist?.name || ''}`)}`,
    }));
  };
  const tracks = (await spotify().catch((e) => { why.push(`spotify ${e.message}`); return null; }))
    || (await itunes().catch((e) => { why.push(`apple ${e.message}`); return null; }))
    || (await deezer().catch((e) => { why.push(`deezer ${e.message}`); return null; }));
  if (!tracks) return json({ error: `song search failed: ${why.join(', ')}` }, 502);
  return json({ tracks });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/notify') {
      if (request.method === 'OPTIONS') return json({});
      if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
      try { return await handleNotify(request, env); } catch (e) { return json({ error: String(e.message || e) }, 401); }
    }
    if (pathname === '/api/spotify') {
      if (request.method === 'OPTIONS') return json({});
      try { return await handleSpotify(request, env); } catch (e) { return json({ error: String(e.message || e) }, 401); }
    }
    return env.ASSETS.fetch(request);
  },
};
