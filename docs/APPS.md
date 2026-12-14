# Bimzi apps (Windows, Mac, Linux, Android, iOS)

All apps are thin shells that open https://bimzi.live/app. A website update
reaches every app at once, so the apps rarely need a new build.

| App | Folder | Built by | File people download |
| --- | --- | --- | --- |
| Windows | apps/desktop (Electron) | GitHub Actions | Bimzi-Setup.exe |
| Mac | apps/desktop | GitHub Actions | Bimzi.dmg |
| Linux | apps/desktop | GitHub Actions | Bimzi.AppImage |
| Android | apps/mobile (Capacitor) | GitHub Actions | Bimzi.apk |
| iOS | apps/mobile | needs Apple account | use Add to Home Screen for now |

## Make a release (free)

```bash
git tag app-v1.0.0
git push origin app-v1.0.0
```

The "Apps" workflow builds every app and puts them on a GitHub Release.
The download page links to
`https://github.com/ansh44233/arise/releases/latest/download/<file>`, so the
newest release is always what people get. You can also run the workflow by
hand from the Actions tab (it then uploads build artifacts, no release).

Windows and Linux apps update themselves from the newest release.

## What costs money (all optional)

| Item | Cost | Without it |
| --- | --- | --- |
| Windows code-signing certificate | about $100-300/yr | SmartScreen shows "Windows protected your PC". Users click More info, then Run anyway. |
| Apple Developer account | $99/yr | Mac users right-click the app and choose Open the first time. No iOS App Store app. |
| Google Play developer account | $25 once | Android users install Bimzi.apk directly (allow "install unknown apps"). |

Everything else (building, hosting the files, updates) is free.

## Android signing (free, recommended)

Without a keystore the workflow builds a debug APK, which works but cannot be
updated in place by a later signed one. Make a keystore once and keep it safe:

```bash
keytool -genkey -v -keystore bimzi.jks -alias bimzi -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 bimzi.jks > bimzi.jks.b64
```

Add these GitHub repository secrets (Settings > Secrets and variables > Actions):
`ANDROID_KEYSTORE_BASE64` (contents of bimzi.jks.b64), `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS` (bimzi). Use the same password for the key and the keystore. Never paste them in chat.

## iOS

Free now: open bimzi.live in Safari, tap Share, then Add to Home Screen. It runs
full screen with voice.

App Store later: buy the Apple Developer account, then on a Mac run
`cd apps/mobile && npm ci && npm run ios`, open `ios/App/App.xcodeproj` in Xcode,
pick your team, and upload with Product > Archive. The CI job already checks
that the iOS project builds for the simulator.

## Google Play later

Pay the $25 fee, then upload a signed AAB: in apps/mobile/android run
`./gradlew bundleRelease` with the same keystore.

## Local runs

```bash
cd apps/desktop && npm ci && npm start          # desktop app against bimzi.live
BIMZI_URL=http://localhost:3000/app npm start   # against a local server
cd apps/mobile && npm ci && npm run android     # needs Android Studio
```
