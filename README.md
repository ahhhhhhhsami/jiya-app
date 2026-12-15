# Jiya: version 1 (Home screen)

## 1. Firebase (live content)
1. console.firebase.google.com > create a project > add a **Web** app.
2. Copy the config values into `src/config.js`.
3. Authentication > Sign-in method > enable **Anonymous**.
4. Firestore Database > create (production mode). Paste `firestore.rules` into the Rules tab and publish.

## 2. Build the APK
    npm install
    npx eas-cli@latest login
    npx eas-cli@latest init
    npx eas-cli@latest update:configure
    npx eas-cli@latest build -p android --profile preview
Download the APK from the link shown and install it on both phones.
Keep the same Expo account so later APKs are signed with the same key.

## 3. Allow only your two phones
Open the app on each phone, then long-press the title to see its ID
(also listed under Authentication > Users). Put both IDs into the rules and publish.
Close and reopen the app. Until then it shows the built-in quotes.
Reinstalling or clearing app data creates a new ID: update the rules.

## 4. Update content live (Firebase console > Firestore)
| Where | Field | Effect |
|---|---|---|
| collection `quotes`, one document per quote | `text` (string) | daily quote rotates through these |
| document `settings/main` | `todayNote` (string) | overrides today's quote; delete it to go back |
| document `settings/main` | `startYear` (number) | shows the "days together" counter |

## 5. Update the app's code without a new APK
    npx eas-cli@latest update --channel preview --environment preview --message "tweak"
Close and reopen the app twice to receive it. Adding native features
(maps, location, notifications) needs a new APK.

## Alternative to step 2: build on GitHub
Push this folder to a private GitHub repository (branch `main`). Under **Actions > Build APK**,
open the finished run and download `jiya-apk`. It is signed with the React Native template's
debug key, which suits personal installs. An APK built this way does not receive
`eas update`, and cannot be installed over an EAS-built one (uninstall first).

## iPhone / web version
Build command: `npm run build:web`  Output folder: `dist`
Host it free on Cloudflare Pages (works with private repos): Workers & Pages > Create > Pages >
Connect to Git > pick this repo > build command `npm run build:web`, output directory `dist`.
Then on the iPhone: open the link in **Safari** > Share > **Add to Home Screen**.
(GitHub Pages is not an option: private repos need a paid GitHub plan.)

## Albums, photos and background (Memories tab)
Photos are stored compressed inside Firestore (no billing plan needed). Both phones can create albums,
add several photos at once (up to 20 per pick), and delete.
1. Firestore > Rules: paste `firestore.rules`, replace `CHANGE-THIS-SECRET-WORD` with your own
   lowercase word or phrase (3+ words is safest), and Publish. Never commit the real word to GitHub.
2. On each phone: Memories tab > type the same secret word once.
3. Home > "Set a background photo" picks the background. It is stored privately and shown on both phones.
Limits: 200 photos per album are shown; photos are shrunk to about 1280 px (originals stay in Google Photos).

## Videos (Cloudinary, free plan)
1. Create a free account at cloudinary.com. On the dashboard copy the **Cloud name**.
2. Settings (gear) > Upload > Upload presets > Add upload preset: **Signing mode = Unsigned**, folder `jiya`
   (optional but tidy), allowed formats `mp4,mov,webm,m4v,3gp`. Save and copy the preset **name**.
3. Put both in `src/config.js` (`cloudinary`), commit, and the apps rebuild.
Free plan limit: 100 MB per video. Deleting a video in the app removes it from the album; the file stays in
Cloudinary until you delete it there (Media Library).

## Letters and the heart
"Open when…" letters live in the `letters` collection; the "Thinking of you" heart is one document per person in `pings`.
Both need the `letters` and `pings` blocks from `firestore.rules` published. Each phone asks "Who is this phone?" once.
The heart shows live when the other phone has the app open (and the next time it opens). Real push needs FCM — not set up.

## Location
Opt-in per phone ("Share my location" on Home). Android updates about every 15 min in the background (foreground-service notification, needs "Allow all the time").
iPhone web only updates while the app is open. Stored in `locations/{Sami|Jiya}`; needs the `locations` rules block.

## Calls
Home → "Call <name>": phone call (dials the number each person saved in-app, stored in `phones/`) or app call (WebRTC voice, signalled through `calls/live`).
App calls ring only while the other app is open; push ringing and video are later steps. Add a TURN server to `iceServers` in `src/config.js` if calls fail on mobile data.
Needs the `phones` and `calls/live` rules blocks.

## Push notifications (in progress)
`worker/index.js` sends pushes (needs secret `FCM_SERVICE_ACCOUNT`); `src/push*.js` registers phones in `tokens/`.
Still to set: `pushApi` and `vapidKey` in `src/config.js`, `google-services.json` + `android.googleServicesFile` in app.json. The button stays hidden until then.

## Songs
"Songs" tab: search Spotify through the Worker (`/api/spotify`, secrets SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET), send a song with a note, newest 20 kept in `songs/`. Needs the `songs` rules block.

## Scratch a surprise
Home button opens a scratch card with a random quote meant for the other person; reveal, then Send / Save / Scratch another.
Quotes live privately in `spicy/` (with a `for` tag), sends in `sent/`, saved ones in `favs/`. Quotes are added in-app ("+ Add quotes"; `## For him` / `## For her` / `## All` headings tag them). Needs those rules blocks.

## Chat
"Chat" tab: live two-person messages in `chat/` (latest 100 shown), read marks in `chatmeta/`, generic push ("New message") at most once a minute. Needs the `chat` and `chatmeta` rules blocks.

## Chat media
`+` in chat: photos/videos (Cloudinary, same preset as album videos) and a built-in sticker pack. Optimized by default (photos shrunk to 1600 px, videos streamed as light H.264); "Original quality" sends the file untouched (10 MB photo / 100 MB video limits). Needs the updated `chat` rules block.

## Look
Modern dark theme (`src/theme.js`): near-black surfaces with one rose accent, Feather icons (`@expo/vector-icons`), bottom tab bar, tile-based Home, settings sheet. The background photo shows only on Home, dimmed.

## Treat me! and moods
Home → "Treat me!": ask the other for Rs 1,000, max 2 a day (`treats/{from}_{date}_{1|2}` ids enforce it in the rules). Other taps "I sent it" → requester taps "Received ✓" (mood becomes Happy, editable). Moods live in `moods/{name}`. No money moves through the app. Amount and limit: `treat` in `src/config.js` (rules also pin the amount to 1000).

## Voice notes
In Chat, tap the mic (shown when the text box is empty) to record, ➤ to send, 🗑 to cancel (max 5 min). Stored on Cloudinary (resource type `video`), played back as MP3 on every phone. Needs the updated `chat` Firestore rules (`dur`, kind `audio`) and mic permission.

## Chat replies and reactions
Swipe a message right (or long-press → Reply) to reply; long-press for emoji reactions. Needs the updated `chat` rules (`reply` field and the reactions `update` rule). Push on iPhone uses data-only messages shown by `public/firebase-messaging-sw.js`.

## Notification sounds (Android)
Settings → Notification sounds. Sounds are generated WAVs in `assets/sounds`, bundled by the expo-notifications plugin. Each sound has its own channel (`hearts_<id>`, `calls_<id>`); the choice is saved in `tokens/{name}` (`hs`, `cs`) and the Worker picks the channel. The iPhone web app cannot change notification sounds.
