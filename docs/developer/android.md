---
title: Android
sidebar:
  order: 6
---

The Android app is the same page inside a Capacitor WebView. It keeps its own database on the phone — SQLite compiled
to WebAssembly, saved in the app's storage after each change — and syncs with its paired devices as the desktop app does.

## Building

```sh
nix develop ./nix#android   # node, a JDK and the Android SDK, whose license this shell accepts
npm install
npm run build:android       # builds the page, makes android/ with X-App's x-app-android and syncs the page in
cd android && ./gradlew assembleDebug
```

`android/` is not kept in git: `x-app-android` makes the Capacitor project from its template when it is missing, with
X-App's version and signing settings (`config/android/release.gradle`) and the icons from `resources/icon.svg`.

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`. Install it with:

```sh
adb install --user 0 -r app/build/outputs/apk/debug/app-debug.apk
```

Without `--user 0`, a Samsung phone also installs it into its Dual Apps profile and shows two icons.

## Releases

Every push to `main` builds the APK in CI's `android` job, on X-App's `app-android` action, kept as the run's artifact,
and a version tag such as `v1.2.3` publishes it as a release, signed with the `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` secrets. Obtainium users get each release.

The release key is made once, inside `nix develop ./nix#android`, with `scripts/android-signing-key.sh`. It saves the key
and its password in `~/.local/share/x-tasks/signing` and uploads them as repository secrets. Back that folder up:
Android installs an update only if it carries the same key. A debug build carries a different key, so it must be
uninstalled before a release build will install.

## Platform differences

- No MCP server.
- Backups go to a folder picked in the phone's storage.
- An older database is backed up before its schema is upgraded.
- Sync needs https, so a server with a private certificate authority needs that authority pasted into the Sync
  settings, as on the desktop.
