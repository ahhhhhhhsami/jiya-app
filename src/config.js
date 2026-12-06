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
};

export const fallbackQuotes = [
  'Jiya, you are my favourite part of every day.',
  'Of all the places I could be, next to you wins.',
  'You make ordinary days worth remembering.',
  'My calm, my chaos, my home. That is you.',
  'I would choose you again, every single time.',
  'Your smile is still my favourite notification.',
  'Wajeeha, loving you is the easiest thing I do.',
];
