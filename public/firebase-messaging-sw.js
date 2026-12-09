// Shows notifications on the iPhone web app when it is closed.
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');
firebase.initializeApp({
  apiKey: 'AIzaSyBA0__7ActqZgllMWl3rrXaZPeRDKQlvFk',
  authDomain: 'jiya-app-ba523.firebaseapp.com',
  projectId: 'jiya-app-ba523',
  messagingSenderId: '730344000073',
  appId: '1:730344000073:web:c54284da97f5e93e3d0d98',
});
firebase.messaging();
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => (l.length ? l[0].focus() : clients.openWindow('/'))));
});
