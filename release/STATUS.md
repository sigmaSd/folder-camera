# Current release status

Updated 2026-12-12 (Africa/Tunis).

## Android 1.0.7 release

- [Android 1.0.7/versionCode 11 is published](https://github.com/sigmaSd/folder-camera/releases/tag/v1.0.7) as a stable release. The phone pairs with a receiver by host name (`pc.home.lan`), not only by IP address, so sync keeps working when the PC's address changes (#2); the name must resolve to private addresses only and the certificate stays pinned. Receiver 2.0.0 gives phones that name.
- Source/tag: `79baf2a3f3f3d44bbe4a75ef4a8563ad1186afe8`. Production app ID and signing certificate are retained.
- Public APK: 2,787,510 bytes; SHA-256 `d9cbb78a1b9cb31075e25d20d6dabed9114e21a2898f11556ac462d1dbf07fd0`. The public download matches the signed local artifact. AAB (upload key, not published): 6,039,585 bytes; SHA-256 `f4d1d5b9b1809a394552fa534b24fef52354b1bd7b7d6648fe6081b2362f1356`.
- Host tests, lint and [Android/receiver CI](https://github.com/sigmaSd/folder-camera/actions/runs/49000371552) pass on the release source; `TlsTest` covers host names (accepted and pinned on a private resolution, refused on a public one). [Device acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/49000371592) passes on the Android 16 4-KB and 16-KB emulators. The Android 17 (37.2) job failed before any test ran (services and user storage were not ready within ten minutes), the known emulator limitation; no Android 17 runtime success is claimed. No phone has paired by host name over a real LAN yet.
- The canonical APK was built with the official F-Droid `buildserver-trixie` image `sha256:dee12d536b891127ee984a699ce6542486f652b740f9f8ed56a9fa5b9c8a2bf2` (JDK 21, Python 3.13.5; 1.0.6's image is no longer in F-Droid's registry); source and binary scans pass. The developer signature copied onto it reproduces the signed APK exactly. Production signature/manifest/legal assets and 16-KB ZIP/ELF alignment pass.
- F-Droid detection, build and index publication are pending.

## Android 1.0.6 release

- [Android 1.0.6/versionCode 10 is published](https://github.com/sigmaSd/folder-camera/releases/tag/v1.0.6) as a stable release. The system back button (or back gesture) in the camera returns to the folder choice, as the camera's back arrow does; before, it did nothing.
- Source/tag: `613b293d486b145070c298660451c29c7d7b64a1`. Production app ID and signing certificate are retained.
- Public APK: 2,787,510 bytes; SHA-256 `2b064d20b1082addf41ccbdfb2104631e0ef2e27b15f7962c09d481e7af103b9`. The public download matches the signed local artifact. AAB (upload key, not published): 6,040,210 bytes; SHA-256 `90482127db1faa7663f1eb4f73d189c6363b6ff0bbc4cf424361d78aab80fb52`.
- [Android/receiver CI](https://github.com/sigmaSd/folder-camera/actions/runs/43741229851) passes on the release source. [Device acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/43741229866) passes on the Android 16 4-KB and 16-KB emulators, including `GateUiTest`'s new system-back check. The Android 17 (37.2) job failed before any test ran (services and user storage were not ready within ten minutes), the known emulator limitation; no Android 17 runtime success is claimed.
- The canonical APK was built with the official F-Droid `buildserver` image `sha256:1ea8bef1820bff06c2974e31b4fc4c79c364cd24231b86e71fa4b926797e0dac`; source and binary scans pass. The developer signature copied onto it reproduces the signed APK exactly. Production signature/manifest/legal assets and 16-KB ZIP/ELF alignment pass. No second clean build was compared for this release.
- F-Droid detection, build and index publication are pending.

## Android 1.0.5 release

- [Android 1.0.5/versionCode 9 is published](https://github.com/sigmaSd/folder-camera/releases/tag/v1.0.5) as a stable release. A new install opens the system folder picker by itself in Pictures/FolderCamera (created on Android 11 and later, Pictures otherwise), so one tap sets the base directory; "Change" starts there too until a folder is chosen.
- Source/tag: `f8e5a47b5a1444825afbd1322f195a84e281f718`. Production app ID and signing certificate are retained.
- Public APK: 2,787,510 bytes; SHA-256 `c753b49cc3f069d4d765b29866a5443d562c01629609dfb29066ef16b4db8654`. The public download matches the signed local artifact. AAB (upload key, not published): 6,040,700 bytes; SHA-256 `76eff4f95b92605dfc9f0aae166508825788b194e77a577c55cb5dfb68e4a67f`.
- Host tests and lint pass; [Android/receiver CI](https://github.com/sigmaSd/folder-camera/actions/runs/43489301588) and the [tagged release build](https://github.com/sigmaSd/folder-camera/actions/runs/43489301606) pass on the tag. On the tag, [device acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/43488667000) passed all instrumentation tests, but the release smoke test still expected the app instead of the new first-launch picker. After a test-only fix that takes the picker's default folder and checks the photo lands in Pictures/FolderCamera, [device acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/43491575956) passes on both Android 16 4-KB and 16-KB emulators on `d5e9ed2`. The Android 17 (37.2) job was cancelled without completing, the known emulator limitation; no Android 17 runtime success is claimed.
- The canonical APK was built with the official F-Droid `buildserver` image `sha256:1ea8bef1820bff06c2974e31b4fc4c79c364cd24231b86e71fa4b926797e0dac`. Source and binary scans pass. A second clean build is byte-identical, and the developer signature copied onto it reproduces the signed APK exactly. Production signature/manifest/legal assets and 16-KB ZIP/ELF alignment pass.
- F-Droid detection, build and index publication are pending.

## Android 1.0.4 release

- [Android 1.0.4/versionCode 8 is published](https://github.com/sigmaSd/folder-camera/releases/tag/v1.0.4) as a stable release. The folder browser lists photos newest first, the viewer swipes between a folder's photos and shows their position, and "Open with" hands the current photo to the user's gallery or viewer app. It also includes the VPN fallback route for pairing and transfers and specific pairing errors.
- Source/tag: `6864045514c54f3b73277f4ef32eedf7c4f8a0d1`. Production app ID and signing certificate are retained.
- Public APK: 2,787,510 bytes; SHA-256 `042e2787df308e93815e9f10201322423daab6a9d34442997fb6ae66eee0d5d5`. AAB (upload key, not published): 6,040,012 bytes; SHA-256 `838c3ff0417a9e405fc0088e85b78fc79a7c51ed05f5c0c18671f0c0a3b9f3da`.
- Host tests and lint pass; [Android/receiver CI](https://github.com/sigmaSd/folder-camera/actions/runs/43204109715) passes on the tag. [Device acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/43238771875) ran on `23c3a7a`, which differs from the tag only in instrumentation-test fixes (the old viewer test did not expect the pager's preloaded off-screen page).
- The canonical APK was built with the official F-Droid `buildserver` image, now `sha256:1ea8bef1820bff06c2974e31b4fc4c79c364cd24231b86e71fa4b926797e0dac` (JDK 21.0.12.1, Python 3.13.5, Gradle 9.4.0): the earlier pinned digest is no longer served by GitLab and the local copy had been pruned. Source and binary scans pass. A second clean build is byte-identical, and the developer signature copied onto it reproduces the signed APK exactly. Production signature/manifest/legal assets and 16-KB ZIP/ELF alignment pass.
- F-Droid detection, build and index publication are pending.

## Receiver 2.0.0 and receiver engine 1.4.0 releases

- [Desktop receiver 2.0.0 is published](https://github.com/sigmaSd/folder-camera/releases/tag/receiver-v2.0.0) on Electron and Node (Deno removed), with 12 packages (AppImage, .deb, .rpm for Linux x64/arm64; NSIS for Windows x64/arm64; dmg and zip for macOS arm64/x64) and SHA256SUMS. New: network choice and host names (#2), a new-version notice. The site's downloads now point to 2.0.0. [Receiver engine 1.4.0](https://github.com/sigmaSd/folder-camera/releases/tag/receiver-engine-v1.4.0) (Node package) adds `setNetwork`, `listLanChoices` and `hostName`.
- Source/tag: `d92613848aa74d8411377328ce6abdfba95d0501`. [Receiver CI](https://github.com/sigmaSd/folder-camera/actions/runs/48998277611) passes on Linux, Windows and macOS (tests, build, window and headless start); the [release build](https://github.com/sigmaSd/folder-camera/actions/runs/48998950550) packaged all six targets and started the Linux x64 AppImage headless. Not yet checked: installing on Windows and macOS by hand, and a phone pairing by host name, which needs Android 1.0.7 (unreleased).

## Receiver 1.2.0 release

- [Desktop receiver 1.2.0 is published](https://github.com/sigmaSd/folder-camera/releases/tag/receiver-v1.2.0) with all six native installers, SHA256SUMS and a build manifest. Its control API manages phones, arrivals and listening (`GET /devices`, `POST /devices/<id>/revoke`, `GET /arrivals`, `POST /start`, `POST /stop`), and `--exit-with-stdin` ties a receiver to the app that started it. The site's downloads now point to 1.2.0.
- Source/tag: `365e89947d41ab2b449fdd942fefdc0300da203e`. [Desktop acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/41609031356) passes on all six targets. The installers were attached from that run by [the attach workflow](https://github.com/sigmaSd/folder-camera/actions/runs/41612882085), after matching the published SHA256SUMS. The CI Linux x64 AppImage was also run headless with `--exit-with-stdin` on Fedora 44: every control route answered as documented, and it exited cleanly when its stdin closed. In about 40 exits, 2 took longer: once more than 10 s, once 16 s ending in a crash (exit 139), both after the instance file was removed; not reproduced in 30 later runs.

## Receiver 1.1.0 release

- [Desktop receiver 1.1.0 is published](https://github.com/sigmaSd/folder-camera/releases/tag/receiver-v1.1.0) with all six native installers, SHA256SUMS and a build manifest. It adds `--headless`, the loopback control API (`GET /status`, `POST /pairing`) and following the PC to a new LAN address. The site's downloads now point to 1.1.0.
- Source/tag: `1e81f3acf2549f1a1272eecc5e4605ab14e0a7a5`. [Desktop acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/40029648282) passes on all six targets; the Apple Silicon job passed on its second attempt after its first DMG startup timed out at 60 s, while the same build's directory startup had passed. Published asset digests match the accepted artifacts. The CI Linux x64 AppImage was also run headless on Fedora 44, where `GET /status` and `POST /pairing` returned a valid code.
- Android 1.0.4/versionCode 8 was first prepared on the same source ([Android/receiver CI](https://github.com/sigmaSd/folder-camera/actions/runs/40029648172) and Android 16 device acceptance passed there). It was released later from a newer source; see "Android 1.0.4 release" above.

## Android 1.0.3 release

- [Android 1.0.3/versionCode 7 is published](https://github.com/sigmaSd/folder-camera/releases/tag/v1.0.3) as a stable release. Settings → PC sync now links directly to the Windows, macOS and Linux receiver downloads and explains installation/pairing.
- Source/tag: `4c981879c01c4b8e553e657a1ef2f9316f47603c`. Production app ID and signing certificate are retained.
- Public APK: 2,750,646 bytes; SHA-256 `ec45f18de5e7fb7c395b01933d7e0e710d3963690e5e8d9c43a68dfd7bdb5aa6`. The public download matches the signed local artifact.
- All 16 host tests and lint pass. [Android/receiver CI](https://github.com/sigmaSd/folder-camera/actions/runs/39141242116) passes on the release source. Clean official F-Droid/JDK 21 source/APK scans pass; a second clean build reproduces the signed APK byte for byte. F-Droid's reference verifier accepts the public APK against that independent build and confirms its allowed signer. Production signature/manifest/legal assets and 16-KB ZIP/ELF alignment pass.
- The F-Droid update checker detects 1.0.3/code 7 and generates its pinned build automatically; metadata parsing/lint pass. Official F-Droid build/index publication is pending. A newer release can supersede a pending older version; watch for 1.0.3 or later rather than requiring 1.0.2 specifically.
- New native acceptance is still running in [the release matrix](https://github.com/sigmaSd/folder-camera/actions/runs/39141242121); prior Android 16 4-KB/16-KB coverage is recorded below. Android 17 emulator readiness remains a known limitation. No new Android 17 runtime success is claimed.
- APK published; upload-key AAB prepared locally for the future verified Play organization account. No Play upload was performed.

## Android 1.0.2 release history

Updated 2026-10-18 (Africa/Tunis).

- Android UX fixes merged in [PR #1](https://github.com/sigmaSd/folder-camera/pull/1).
- [Android 1.0.2/versionCode 6 is published](https://github.com/sigmaSd/folder-camera/releases/tag/v1.0.2) as a stable release, using the existing production app ID and signing certificate. Source/tag: `2467113340075c6abb84b6c107b0e62387364b63`.
- Public APK: 2,746,550 bytes; SHA-256 `c5ce8c83207d809adcbcc40715c096634935e6f5a60bbcae246fe5781fcb0bf8`. The downloaded release matches the signed local artifact.
- Clean official F-Droid/JDK 21 source and APK scans pass. A second clean build reproduces the signed APK byte for byte. The full F-Droid build also downloads the public 1.0.2 APK, successfully compares it against the source rebuild and verifies the allowed signer. Signature, production identity, bundled legal assets and 16-KB ZIP/ELF alignment pass.
- Official F-Droid lists 1.0.1. Running its update checker against the official recipe detects 1.0.2/code 6 and generates the new build automatically. Official build/index publication is pending; no duplicate update MR was filed.
- [Build and test CI](https://github.com/sigmaSd/folder-camera/actions/runs/39121155018) passes on the exact release source. All 16 host tests and lint pass (0 errors, 47 advisory warnings). [Native acceptance](https://github.com/sigmaSd/folder-camera/actions/runs/39121154712) passes 11 tests and optimized capture/restart checks on both Android 16 4-KB and 16-KB emulators. See [testing evidence](../docs/testing.md).
- Android 17 emulator testing remains blocked by platform services/credential storage failing to become ready. No Android 17 runtime success is claimed.
- Google Play publication still requires the owner's verified organization account.

## Historical release preparation

# Store publication status

Updated 2026-10-04 (Africa/Tunis). This is a factual checklist, not a claim that either store listing is live.

## Completed

- Public source: https://github.com/sigmasd/folder-camera
- Product/privacy/support site: https://sigmasd.github.io/folder-camera/
- Production ID io.github.sigmasd.foldercamera; debug is separate.
- In-app offline privacy policy, source/license access and adaptive icon.
- Signed developer APK and separate upload-key-signed AAB; private credentials kept outside Git with verified encrypted recovery backup.
- Production signature/manifest/16-KB ZIP/native ELF checks passed.
- Official Google bundletool validation and JAR signature verification passed for the AAB.
- Android/receiver CI and 13 Android host tests/16 receiver tests passed.
- Eight native Android 16 tests passed on both 4-KB and 16-KB emulator images.
- Official F-Droid metadata lint, clean source build and source/binary scans passed.
- Official F-Droid independently rebuilt v1.0.0 and verified it against the downloaded upstream APK with the allowed developer signing certificate.
- Public signed upstream candidate: https://github.com/sigmasd/folder-camera/releases/tag/v1.0.0 (marked prerelease).
- Fastlane-compatible title, descriptions, changelog, icon, feature graphic and two visually checked native UI screenshots prepared.
- Main CI: https://github.com/sigmasd/folder-camera/actions/runs/37225852712
- Native Android 16 results: https://github.com/sigmasd/folder-camera/actions/runs/37225852701 (both API 36 jobs pass; API 37.2 cannot complete instrumentation).
- F-Droid submission: https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51190 — open for maintainer review. One recipe file, branch `folder-camera`, commit `21579bffd0a9aac3b7657ddeb9614df811a3fd3a`; listing assets stay upstream.
- Exact pinned source `b169eb51a8f195c05051001c906ef4d4e90dedf5` clean build, source/APK scans, lint and reference-signature reproduction passed.
- GitLab pipeline: https://gitlab.com/sigmaSd/fdroiddata/-/pipelines/2911353093 — all nine jobs passed, including full build and APK check.
- Thirteen report entries (required permissions, no R8 marker, and informational signing/ABI/assets notices) are explained in the MR comment: https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51190#note_3951938192

## Validation blocker

- Android 17 / API 37.2: expanding userdata to 8 GB fixed installation (6.8 GB free). The emulator then repeatedly aborts SurfaceFlinger/RegionSampling in mapper.ranchu (`Assertion failed: !rcEnc->featureInfo()->hasReadColorBufferDma`), restarts system services and kills the instrumentation app under memory pressure. Zero app tests complete. Graphics compatibility and a stable API-37 emulator/device still need validation; no API 37 pass is claimed.

## External requirements

- Official F-Droid maintainer review and build/publication. Submission is filed; admission is not yet confirmed.
- Verified SARL organization Play account: legal identity/D-U-N-S/website, owner terms/registration payment, merchant/bank verification and release access.
- Owner decision on one-time Play price and final public company support email/phone/legal details.
- Owner must copy signing-backup.fcbackup and recovery-password.txt to separate safe offline locations. Do not send key passwords or banking/identity documents in chat or Git.

The official F-Droid merge request is filed. No Google Play upload or production rollout has been filed yet. The current GitHub APK is an explicitly marked release candidate. Official F-Droid publication depends on its maintainers accepting the merge request; Play publication depends on Google review and the account gates above.

## Desktop receiver release — 2026-10-05

- Published all six native installers: https://github.com/sigmaSd/folder-camera/releases/tag/receiver-v1.0.0.
- Native source/tests, rendered GUI startup/clean exit and actual installer checks pass on Linux x64/ARM64, Windows x64/ARM64 and macOS Intel/Apple Silicon: https://github.com/sigmaSd/folder-camera/actions/runs/37270255254.
- Twenty receiver tests pass on each target; cached CLI HTTPS/restart/revocation smoke and local native Linux GUI smoke pass.
- Windows installs per user to avoid the reproduced upstream WebView2 Program Files cache failure. ARM64 MSI schema is corrected to Installer 5.0. macOS closes its window and naturally drains the runtime rather than exiting it abruptly.
- SHA256SUMS and source/CI provenance accompany the binaries; published asset digests were verified against the accepted artifacts. No Android APK changes were made for this receiver release.
- README and product website include native Android fixture screenshots and a labelled desktop interface preview. The F-Droid description now embeds its two native Android screenshots; its recipe and pinned source remain unchanged.
- The owner tested the receiver and approved promotion to stable on 2026-10-05. Desktop trusted publisher signing/Apple notarization remains pending. Linux requires WebKitGTK 4.1/GTK 3 (Ubuntu 24.04 tested); Windows requires WebView2. Automatic Android mDNS address rediscovery remains deferred as specified.

## F-Droid review correction — 2026-10-06

- linsui requested R8 and closed !51190 for not using the official template. The exact App inclusion checklist is now used; the owner's disclosure and screenshots are preserved.
- Android 1.0.1/versionCode 5 enables R8 and resource shrinking. Signed APK size is 2,742,454 bytes, down from 13,097,794. Published at https://github.com/sigmaSd/folder-camera/releases/tag/v1.0.1.
- Recipe retains only the latest version; source ba0ed7f4c503f0594e8b5af738d193709cbd23aa; fork commit 9fea7c2e49c6d8aa7467a47d44d003f9e38d3226.
- Release build/lint and thirteen host tests pass. Native Android 16 tests and optimized-APK capture/restart check pass on the 16-KB image. The 4-KB optimized capture/restart check also passes after bounded accessibility synchronization; Android 17 emulator remains blocked by known platform failures.
- Official F-Droid source/APK scans, independent byte-identical reproduction, full published-reference comparison/allowed signer, signature/identity/licenses and 16-KB alignment all pass. All nine current GitLab jobs pass in pipeline 2916670653.
- Signing identity and existing v1.0.0 tag/assets are retained. The 1.0.1 AAB is prepared locally for a future owner-verified Play account, without upload.
