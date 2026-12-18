# Breev mobile

Android and iOS use the same React source as the website inside Capacitor. The app ID is `app.breev.mobile`. Only the native app replaces the landing page with onboarding. For a browser preview run `npm run dev` from client and open `/?mobile=1` in a fresh browser profile.

## Build

1. Install the dependencies with `npm ci` in client using Node 22 or later.
2. Run `npm run mobile:sync` after changing the frontend or its environment. This builds the web assets and copies them to both native projects.
3. For Android, use `npm run mobile:android` to open Android Studio or run `.\gradlew.bat :app:assembleDebug` in client/android with JDK 21 and ANDROID_HOME configured. The debug APK is under app/build/outputs/apk/debug.
4. For iOS, run `npm run mobile:ios` on a Mac with Xcode. Select a signing team and a device in Xcode. The project uses Swift Package Manager.

Debug packages are for testing. Use your own signing credentials for release builds and keep them outside the repository.

## Deployment

Deploy the updated server and web client together. The native build defaults to https://wechat-1pkt.onrender.com for both HTTP and Socket.IO. Override VITE_API_URL and VITE_SERVER_URL before building to use a different HTTPS backend. Set CLIENT_URL on the server to the web deployment origin. Use NODE_ENV=production on HTTPS for secure refresh cookies.

The server allows the bundled Android and iOS origins in addition to CLIENT_URL. Session refresh uses the native HTTP cookie jar in the apps. Presence and call routing are kept in one server process. Keep a single backend instance until a shared presence store and cross-instance signaling are implemented.

Calls require both apps to be connected. Closed-app ringing would need push notifications and native call integration. For networks that block direct WebRTC, configure TURN_URLS (comma-separated turn or turns URLs) and TURN_SHARED_SECRET on the server with a matching coturn REST configuration. Authenticated sockets receive temporary credentials. The signing secret must stay on the server. VITE_CALL_RELAY_ONLY=true forces relay-only routing and prevents calls if the relay is unavailable. The older VITE_TURN_URL, VITE_TURN_USERNAME and VITE_TURN_CREDENTIAL fallback is visible to clients and should only contain limited test credentials.

## Calls that ring but never connect

Both clients and the server must support call_restart. After 6.5 seconds without a media connection the caller requests a fresh ICE exchange with the answering device. The retry bundles gathered addresses with the offer and answer to tolerate dropped candidate events. A retry cannot bypass networks that prohibit direct communication.

For production, provide a reachable TURN service. For example, replace relay.example.com with the actual coturn host and configure the following on the backend only.

    TURN_URLS=turn:relay.example.com:3478?transport=udp,turn:relay.example.com:3478?transport=tcp,turns:relay.example.com:443?transport=tcp
    TURN_SHARED_SECRET=<same secret as coturn static-auth-secret>

Use only listeners actually configured on that host. The TLS listener needs a matching certificate. Check the relay's public address and firewall rules for its allocated media ports. Restart the backend and reconnect both devices. To verify the relay, build a test client with VITE_CALL_RELAY_ONLY=true on both ends. Call between mobile data and Wi-Fi and confirm two-way media and a selected relay candidate in browser WebRTC diagnostics. Never share complete candidate logs, SDP or credentials. Return to the intended routing policy after testing.

## Checks

From the repository root run `npm --prefix server run build` then `node --test server/test/login-origin.cjs server/test/mobile-calls.cjs` with both dependency trees installed. The socket test uses local clients and stubbed account and database services.

For a release check, use two different test accounts in a direct conversation. Confirm online visibility with privacy settings allowing it. Background and resume the phone, change networks, then check that the laptop sees it again. Call in both directions, allow microphone and camera access, verify two-way sound, mute, switch cameras and hang up. Repeat with a second device signed into the receiving account. Only the answering device should stay in the call.
