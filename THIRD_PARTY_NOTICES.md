# Third-party notices

Folder Camera app and receiver source: Copyright 2026 Folder Camera contributors. Licensed under **GPL-3.0-or-later**; the full GPL v3 text is in `LICENSE`. This grant permits version 3 or any later version. Development JPEG fixtures are part of this project under the same license. TLS tests generate temporary credentials at runtime; private keys are not stored in source.

Android runtime dependencies include AndroidX/Jetpack (The Android Open Source Project), Kotlin/coroutines (JetBrains and contributors), CameraX, Room, Compose, WorkManager, DocumentFile, OkHttp/Okio (Square and contributors), ZXing (ZXing authors), and Guava/listenablefuture (Google and contributors). These families are Apache-2.0, compatible with GPL v3. The canonical Apache license is in `third_party/licenses/Apache-2.0.txt`; artifact-supplied copyright/license/notice files are preserved in `third_party/licenses/android/`. The resolved artifact/license inventory is in `docs/android-runtime-dependencies.md`.

The desktop receiver bundles qrcode (soldair/node-qrcode contributors), PNGJS, DijkstraJS, @peculiar/x509 and its ASN.1 packages (PeculiarVentures), tsyringe (Microsoft), reflect-metadata (Microsoft, Apache-2.0), tslib (Microsoft, 0BSD) and their MIT/ISC dependency tree, and runs on Electron (MIT) with Chromium (BSD-style and others; LICENSES.chromium.html ships with each package). Copyright/license files are copied verbatim from the pinned packages to `third_party/licenses/receiver/`; see `third_party/receiver/README.md` and `receiver/pnpm-lock.yaml` for exact versions and integrity hashes. These licenses permit use under GPL v3 subject to preserving their notices.

Gradle wrapper: Gradle contributors, Apache-2.0. Android build tools/SDK and the Android platform are development/system components, not proprietary app runtime dependencies. Robolectric, JUnit and AndroidX Test are test-only and are not included in the release APK. OpenSSL is a separately installed host tool; retain their distribution notices when redistributing those tools. No proprietary Play Services, ML Kit, Firebase, tracker, advertising or crash-reporting runtime is included.

This inventory is a source/dependency audit, not a guarantee of F-Droid inclusion. Re-audit all resolved artifacts and notices when dependencies change or when preparing a release.

Store feature graphics render Open Sans (Apache-2.0) from the build host. No font binary is redistributed; project camera artwork is original GPL-3.0-or-later code-native artwork.
