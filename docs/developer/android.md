---
title: Android
sidebar:
  order: 6
---

The Android app is the same page inside a Capacitor WebView. It keeps its own database on the phone — SQLite compiled
to WebAssembly, saved in the app's storage after each change — and syncs with its linked devices as the desktop app does.
The page runs its own libp2p node and reaches daemons over WebRTC-Direct on their sync port, 23928 UDP; it listens
for nothing itself, so a daemon lists a phone once the phone has connected to it.

## Building

```sh
nix develop ./nix#android   # node, a JDK and the Android SDK, whose license this shell accepts
npm install
npm run build:android       # builds the page, makes android/ with X-App's x-app-android and syncs the page in
cd android && ./gradlew assembleDebug
```

`android/` is not kept in git: `x-app-android` makes the Capacitor project from its template when it is missing, with
X-App's version and signing settings (`config/android/release.gradle`), a network rule allowing plain http only to the
phone itself, and the icons from `resources/icon.svg`.

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`. Install it with:

```sh
adb install --user 0 -r app/build/outputs/apk/debug/app-debug.apk
```

Without `--user 0`, a Samsung phone also installs it into its Dual Apps profile and shows two icons.

## Emulator

```sh
nix develop ./nix#android-emulator
x-tasks-emulator &           # starts an Android 36 emulator; its device lives in ~/.local/share/x-tasks/avd
x-tasks-emulator-install     # builds the app, then installs and opens it on the emulator only
adb -s emulator-5554 reverse tcp:3918 tcp:3918   # lets the emulator reach a local server's web UI
```

Android only allows https, except to `localhost`, so `adb reverse` is how to reach a local plain-http web UI. Sync
does not go through it: it runs over libp2p on the sync port.

## Releases

Every push to `main` builds the APK in CI's `android` job, on X-App's `app-android` action, signed with the
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` secrets, and the `release` job publishes
it on X-App's `app-release` as the latest release, `v<version>.<run>`, beside the AppImage and Flatpak. Obtainium users
get each build. A push without the key fails the `android` job, so nothing unsigned is published.

The release key is made once, inside `nix develop ./nix#android`, with X-App's `npx x-app-android-key`. It saves the key
and its password in `~/.local/share/x-tasks/signing` and uploads them as repository secrets. Back that folder up:
Android installs an update only if it carries the same key. A debug build carries a different key, so it must be
uninstalled before a release build will install.

## Platform differences

- No MCP server.
- Backups go to a folder picked in the phone's storage.
- An older database is backed up before its schema is upgraded.
- Sync runs over libp2p and needs no certificate. A daemon's web UI is https only; the app asks to trust a daemon's
  self-signed certificate the first time it connects, by the fingerprint that daemon's Daemon settings show.
