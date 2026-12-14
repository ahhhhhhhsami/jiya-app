// Firebase web config (public by design; access is controlled by the Firestore rules).
export const firebaseConfig = {
  apiKey: 'AIzaSyBA0__7ActqZgllMWl3rrXaZPeRDKQlvFk',
  authDomain: 'jiya-app-ba523.firebaseapp.com',
  projectId: 'jiya-app-ba523',
  appId: '1:730344000073:web:c54284da97f5e93e3d0d98',
};

export const couple = {
  me: 'Sami',
  her: 'Jiya',
  fullName: 'Wajeeha',
  anniversary: { day: 27, month: 8 }, // 27 August
  // Year your story started, e.g. 2023. Can also be set live in Firestore: settings/main > startYear
  startYear: null,
  together: { year: 2024, month: 3, day: 17 }, // together since 17 March 2024
};

// Built-in quotes (shown even offline). Quotes added in Firebase are added to this list.
export const fallbackQuotes = [
  "What's the point of being the most beautiful shade of blue when your favourite colour is green?",
  "Some people spend their lives looking for home. I only had to find you.",
  "Respect is the quietest form of love, and the one I promise never to run out of.",
  "Sometimes I miss you in the middle of a sentence, in the middle of a crowd, in the middle of nothing. That's how I know it's real.",
  "They say the eyes are the window to the soul. Yours are the reason I keep forgetting what I was saying.",
  "Philosophers spent centuries asking for the meaning of life. I just asked you if you wanted tea, and got my answer.",
  "The world is loud. Your voice is the only noise I would call peace.",
  "I don't need us to agree on everything. I only need us to keep choosing the same table at the end of the day.",
  "The saddest thing about time is that it lets me love someone this much and still keeps ending the day.",
  "I believe in free will, right up until you walk into a room.",
  "Of all the colours in the world, I love that yours is black: the one that never needs to shine to be noticed.",
  "You didn't complete me. I was whole. You just made wholeness feel warmer.",
  "Anyone can love you on a good day. I'm here to prove I'm better at the bad ones.",
  "Distance is just love testing how far it can reach.",
  "Be careful when you smile at me like that. I'm a man of principles, and you're a very good argument against all of them.",
  "If life is a long argument with fate, you're the part where I'd gladly lose.",
  "If I could live my life again, I'd repeat every mistake, as long as every road still ended at you.",
  "I admire your patience more than your beauty, though I'd be lying if I said I didn't notice both.",
  "My only fear is running out of time before I've told you what you mean to me, so I'll keep telling you.",
  "I'd say you're my weakness, but it's more accurate to say I stopped trying to be strong around you.",
  "Happiness may not be a place we reach, but a person we return to. Mine has your name.",
  "I won't promise a life without storms. I'll promise to hold the umbrella, and to get wet on purpose.",
  "Some days I'm not strong. Thank you for loving me anyway, and for making weakness feel safe.",
  "The day is for the world. The night is for us. Don't make plans.",
  "We were two stubborn stories that learned to share one ending.",
  "Somewhere between \"good morning\" and \"good night,\" I lose all my self-control. You know exactly where.",
  "Some people collect memories. I'd rather collect your laughs, your glances, and the way you pretend you don't know what you're doing to me.",
  "You're dangerous in black, and you know it.",
  "If I could ask for one thing tonight, it wouldn't be the stars. It would be you, closer.",
  "Love me slowly, tease me often, and I'll spend a lifetime being very, very easily distracted.",
];

// In-app update prompt (Android APK only). The repo must be public so the phone can download the APK.
export const updates = { repo: 'ahhhhhhhsami/jiya-app' };

// Videos are stored on Cloudinary (free plan). Fill these in after creating the account:
// cloudName = shown on the Cloudinary dashboard; uploadPreset = an UNSIGNED upload preset's name.
export const cloudinary = { cloudName: 'intv60cb', uploadPreset: 'jiya_videos' };

// Used for in-app calls. STUN is free; add a TURN server here if calls ever fail on mobile data.
export const iceServers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

// Address of the Cloudflare Worker that sends push notifications (used by the Android app; the web app uses its own address).
export const pushApi = 'https://jiya-app.mughalsam97.workers.dev';
// Public web-push key from Firebase → Project settings → Cloud Messaging → Web configuration.
export const vapidKey = 'BOVjvROQTnycIgGesTWKKXjSMoPoSTs-ORb70jZ50fnO-uhyT7lF6ZjVryBYe_c4y2E1ln71Os003Z3gHQPz-As';

// "Treat me!" requests: this amount, this many per person per day.
export const treat = { amount: 1000, perDay: 2, currency: 'Rs' };
