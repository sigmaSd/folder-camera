# Folder Camera

Native Kotlin Android folder camera with an optional desktop receiver for Linux, Windows and macOS. The phone is fully usable offline, without pairing, an account, or a PC. Licensed GPL-3.0-or-later. Available free on [F-Droid](https://f-droid.org/en/packages/io.github.sigmasd.foldercamera/). A one-time paid Google Play download is planned. Store submission status is tracked in [release/README.md](release/README.md).

## Screenshots

<p>
  <a href="site/assets/screenshots/android-paths.png"><img src="site/assets/screenshots/android-paths.png" width="220" alt="Android path selection with searchable nested folders"></a>
  <a href="site/assets/screenshots/android-camera.png"><img src="site/assets/screenshots/android-camera.png" width="220" alt="Android camera controls with destination, flash and zoom"></a>
  <a href="site/assets/screenshots/android-settings.png"><img src="site/assets/screenshots/android-settings.png" width="220" alt="Android local storage and optional PC sync settings"></a>
</p>

Native Android captures with sample folders/photos. The emulator capture omits the live camera preview.

[![Desktop receiver interface preview](site/assets/screenshots/desktop-receiver.jpg)](site/assets/screenshots/desktop-receiver.jpg)

Desktop interface preview with sample data. [Download the Android APK and desktop receiver](https://sigmasd.github.io/folder-camera/).

## Android build

Requirements: JDK 21 for release/F-Droid parity (prototype checks also ran on JDK 25), Android command-line SDK tools, SDK platform **37.0**, Build Tools **36.0.0**. No Android Studio is required.

```sh
sdkmanager 'platforms;android-37.0' 'build-tools;36.0.0' 'platform-tools'
export ANDROID_HOME="$HOME/Android/Sdk"
cd android
./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Alternatively, put `sdk.dir=/absolute/sdk/path` in untracked `android/local.properties`. The Gradle wrapper and its distribution checksum are pinned. `android/app/schemas/` contains the Room schema. First builds and Robolectric SDK downloads need internet; application runtime does not.

Production application ID: `io.github.sigmasd.foldercamera` (debug adds `.debug`); minSdk 26 (Android 8), target/compile SDK 37 (Android 17). API 26 is a conservative product support floor, above the libraries’ API-23 minimum; Keystore/SAF/network APIs were checked with minSdk lint. API 23–25 compatibility is not claimed. Kotlin is built into AGP 9.1.1; Compose compiler 2.2.10, KSP 2.3.12, Compose BOM 2026.09.00, CameraX 1.6.2, Room 2.8.5, WorkManager 2.11.2. Other supported stable dependencies are pinned in `android/app/build.gradle.kts`.

## Standalone use

1. Choose a base directory through the system folder picker. Prefer an on-device folder such as Pictures/FolderCamera. The app keeps the specific tree grant, without broad storage access.
2. Enter a relative path or select a folder from **Paths**, for example `Projects/Job A/Before` or `Été/صور/قبل`, then **Start camera**. The previous path is only a suggestion.
3. Allow camera access, then take any number of JPEG photos. The full destination stays visible. **Change folder** edits the destination; cancel keeps the confirmed session.
4. Browse **Folders** to preview, share, or export photos. Photos in the selected public tree survive uninstall. App-private staging, metadata, and credentials do not.

**Paths** lists the complete folder tree in the selected base directory, including empty folders and ancestors. Use search to find a nested path directly, or the row arrow to open subfolders. There is no 20-item recency limit; rows are rendered lazily and the directory scan runs off the UI thread. Tap a folder to fill the path, then Start camera to confirm.

The camera has **Off**, **Auto**, **Flash** (at shutter), and **Always on** (continuous torch) modes when supported. Pinch the preview or use the zoom slider; the range follows the device’s CameraX limits. Light and zoom selections survive rotation within the active session.

Rotation and an ordinary background return retain the in-memory session. A fresh Activity/ViewModel after a closed task or process restart returns to the path gate. Settings and browsing work without a capture destination.

Local saving uses a private CameraX staging file, persisted metadata, a separately journaled SAF document URI, and a size/SHA-256 check of the completed public copy. The app says Saved locally only after verification. On a provider failure it retains staging. Regrant the **original** folder, restore provider availability/free space, and choose **Retry local saves**. A verified retained staging photo can also be exported through Settings if the original root is no longer recoverable; this does not silently move its original destination or upload task. Changing the base applies to new sessions; earlier grants and locations remain. Failed/incomplete known documents are excluded from in-app previews. Other file managers may see an incomplete document while its provider write is in progress; SAF has no universal atomic-publish primitive.

Portable names are preserved exactly. Limits and rejected names are specified in [protocol.md](docs/protocol.md). Accepted paths are never silently trimmed or renamed.

## Desktop receiver

Optional: receives the phone's photos on a PC over your local network, into the same folders you made on the phone.
Packages for Linux (AppImage, .deb, .rpm), Windows and macOS are on the [website](https://sigmasd.github.io/folder-camera/).

- Pair a phone with a QR code; photos travel over HTTPS pinned to the receiver's certificate. No account, no cloud.
- Choose the destination folder, see recent arrivals, disconnect phones.
- Finds the LAN by itself, or listens on an address you choose; phones can reach it by a host name.
- Launch at login, keeps receiving from the tray, says when a new version is out.

[docs/desktop-receiver.md](docs/desktop-receiver.md) covers the network, pairing, the command line, headless mode
and the control API for other apps; [security.md](docs/security.md) its boundaries.

Build from source (Node 24, pnpm):

```sh
cd receiver
pnpm install
vp test
vp run dev   # the app, from the checkout
pnpm cli     # the receiver in a terminal, no window
```

## Verification and remaining device checks

See [testing.md](docs/testing.md) for actual results, blockers, and the acceptance checklist; [protocol.md](docs/protocol.md) for the wire contract; [dependencies.md](docs/dependencies.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the dependency audit. Official F-Droid inclusion is awaiting maintainer review; its clean build, scans and developer-signature APK comparison pass. Release signing keys stay outside Git. The app uses no telemetry, proprietary QR service, Firebase, Play Services, advertising or cloud photo endpoint.

## Public source and release preparation

Source: https://github.com/sigmasd/folder-camera
Product/privacy site: https://sigmasd.github.io/folder-camera/

The signed Android APK and tested desktop installers are published on the product website. Windows/macOS publisher signing and notarization remain pending. Android APK/AAB builds use private keys outside Git; see [release/README.md](release/README.md). The current production identity is distinct from the original prototype `org.foldercamera`; keep the prototype installed while validating the new app and recover/export any private staging before uninstalling it. Saved public-tree photos remain accessible, but private metadata/pairing are not silently transferred between app identities.
