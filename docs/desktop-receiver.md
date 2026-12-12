# Desktop receiver

The desktop receiver (`receiver/`) receives Folder Camera's photos on a PC. It's an Electron app around the receiver
engine (`receiver/src`): the same engine as the command-line receiver and the Node package apps embed, with the same
protocol, state folder and paired phones. Every phone app version pairs with it, old ones included; only a host name
(below) needs the phone app 1.0.7 or newer.

The window shows the pairing QR, the destination folder (chosen with the system's folder dialog), paired phones,
recent arrivals and pause/start. Settings has launch at login, keep receiving when closed (tray icon), the network,
and new-version notices. Packages: AppImage, .deb and .rpm (x64, arm64), a Windows installer (x64, arm64) and a
macOS dmg/zip (Apple Silicon, Intel), on the [website](https://sigmasd.github.io/folder-camera/) and the
`receiver-vX.Y.Z` GitHub releases, with SHA256SUMS. Not signed with a publisher certificate: Windows and macOS ask
once before opening it.

## Network

By default the receiver listens on the PC's own LAN address, found from its interfaces and routes (VPN, container
and tunnel interfaces skipped, no internet request), and follows it when the PC changes network. Phones pin the
receiver's certificate, not its address, but keep the address they paired with: after a change, update it in the
phone's Settings (**Verify and update address**) or scan a new code.

In Settings → Network (or with `--bind` and `--host` on the command line):

- **Address phones connect to**: Automatic, or one of the PC's private addresses (VPN and virtual ones listed,
  marked). A chosen address never moves.
- **Host name**: a name your network resolves to this PC (from the router's DNS, or `name.local`), given to phones
  instead of the IP. It keeps working when the PC's IP changes. The phone connects only if the name resolves to a
  private address, and checks the certificate either way. Phone app 1.0.6 and older can't scan a code with a name:
  leave it empty for them.

Changing either restarts the listener. Paired phones stay paired but keep the address they had: give them the new
one with **Verify and update address**, or scan a new code.

On Fedora, open the receiver's port (8443 unless it said otherwise) in the LAN interface's zone only, never on a
public zone or the router:

```sh
sudo firewall-cmd --zone=home --add-port=8443/tcp            # add --permanent to keep it
sudo firewall-cmd --zone=home --remove-port=8443/tcp         # when no longer needed
```

## Pairing and phones

On first use a single-use pairing QR appears; it expires after five minutes. On the phone: Settings → Pair with a
receiver (grant local network access on Android 17+), scan it, then enable **PC sync**. Manual pairing takes the
same fields: receiver ID, address, certificate fingerprint and secret. Permanent device tokens are never shown or
logged. **Disconnect** (window) or `--revoke` (command line) stops a phone for good; it must pair again.

On the phone, **PC sync** sends **future photos only** by default; to include earlier ones, select their folders
when enabling it. Photos upload only after they are safely saved on the phone. When the PC is unavailable, capture
continues and uploads retry later (Android decides when); **Retry uploads now** retries at once, failed ones
included. Disabling sync stops scheduling; a request already running can still complete.

Keep the state folder: it holds the receiver's identity, certificate and paired phones. Deleting it means pairing
every phone again. Default: `$XDG_STATE_HOME/folder-camera` or `~/.local/state/folder-camera` on Linux,
`%LOCALAPPDATA%\FolderCamera` on Windows, `~/Library/Application Support/FolderCamera` on macOS (an older
`~/.local/state/folder-camera` there is kept), or `--state DIR`.

## Command line

From a checkout, with Node 24 and pnpm (`cd receiver && pnpm install`):

```sh
pnpm cli                         # the remembered folder, network and port; first use: a QR in the terminal
pnpm cli --root ~/Photos --pair  # another folder, and a new pairing QR
pnpm cli --list-devices          # paired phones (receiver stopped)
pnpm cli --revoke DEVICE-UUID    # (receiver stopped)
```

Options: `--root DIR` (default `~/Captures`), `--bind auto|IP`, `--host ip|NAME`, `--port N` (default 8443, the
next free one if taken, unless given), `--state DIR`, `--max-mib` (1–256, default 64), `--concurrency` (1–8,
default 2), `--timeout-seconds` (10–600, default 240). The folder, network and port are remembered
(`receiver-config.json`). A receiver from before the folder was remembered needs `--root` once: it won't guess
where earlier photos went. The app takes the same `--state`, `--root`, `--bind`, `--host` and `--port`.

## Headless mode

`--headless` runs the receiver with no window and no tray icon, on the same state folder. On Linux with no display
(a server), add Chromium's `--ozone-platform=headless`: without it the receiver says so and exits with status 2. If it can't start (the state is in use by the command-line receiver…), it prints why and exits with status
1. `SIGINT`/`SIGTERM` stop it cleanly and remove `desktop-instance.json`. `--background` only hides the window
behind the tray icon (launch at login uses it).

**Embedding the engine.** The engine is also a Node package, `receiver/node` (released as `receiver-engine-vX.Y.Z`
tarballs): an app runs a receiver inside its own process, with no separate program and no window, on its own state
folder.

**Separate instances.** Each state folder is a receiver of its own: its identity, certificate, paired phones, lock,
saved port and `desktop-instance.json`. Another app can run its own receiver next to the user's by giving it its
own `--state` (and `--root`, and `FOLDER_CAMERA_RECEIVER_USERDATA` for Electron's own files); phones paired with
one are unknown to the other.

**Owned by another app.** `--exit-with-stdin` makes the receiver quit cleanly when its standard input closes: the
app that started it keeps its end of a pipe open, and when that app quits, crashes or is killed, the receiver stops
too. Data written to stdin is ignored.

## Local control API

Other apps on the same PC (for example, one that draws the pairing QR itself) can use the desktop receiver's
loopback control listener. This is a stable, versioned local API.

**Finding it.** Once the receiver has started, it writes `desktop-instance.json` (mode 0600) to its state folder:
`{"port": 41234, "token": "<64 hex chars>"}`. The port is random on each launch; read the file again after a
restart. The file is removed on a clean exit.

**Rules.** The listener binds `http://127.0.0.1:<port>` only. Every request must send `Authorization: Bearer
<token>`. Requests with any `Origin` header are refused, so web pages cannot use it. A missing or wrong token, or an
`Origin` header, gets `403` with no body. Unknown routes get `404 {"version":1,"code":"not_found"}`. JSON responses
use `Content-Type: application/json` and `Cache-Control: no-store`.

| Route | Success | Body |
| --- | --- | --- |
| `GET /status` | 200 | `{"version":1,"status":"ready","error":null,"address":"https://192.168.1.38:8443","root":"/home/user/Captures","devices":1,"pairing":{"expiresAt":1792760000000}}` |
| `POST /pairing` | 200 | `{"version":1,"receiverId":"…","endpoint":"https://192.168.1.38:8443","fingerprint":"<64 hex>","secret":"<43 chars>","expiresAt":1792760000000}` |
| `POST /activate` | 204 | none; shows and focuses the window (does nothing in headless mode) |
| `GET /devices` | 200 | `{"version":1,"devices":[{"id":"<uuid>","name":"Pixel 8","pairedAt":1792760000000}]}` |
| `POST /devices/<id>/revoke` | 204 | none; `404 {"version":1,"code":"unknown_device"}` for a phone that isn't paired or is already revoked |
| `GET /arrivals` | 200 | `{"version":1,"arrivals":[{"photoId":"<uuid>","filename":"20261103_101500.jpg","relativePath":"Job A","root":"/home/user/Captures","byteSize":2345678,"receivedAt":1792760000000}]}` |
| `POST /start` | 200 | the `GET /status` body, once the receiver has started or failed to |
| `POST /stop` | 200 | the `GET /status` body, once the receiver has stopped listening |

`GET /status`: `status` is `starting`, `ready`, `pausing`, `stopped` or `error`; `error` is a human-readable
message or `null`; `address` is the HTTPS endpoint phones use (with a host name when one is set), or `null` while
not listening; `root` is the destination folder or `null` before one is set; `devices` counts paired phones that
are not revoked; `pairing` is `{"expiresAt": <ms since epoch>}` while a pairing code is pending, else `null`.

`POST /pairing` issues a fresh single-use code that expires in five minutes, replacing any pending one (the
window's QR, if shown, switches to it). Encode the response body, unchanged, as the QR text: it is exactly the
payload the Android app scans. Treat `secret` as sensitive and do not log it. When the receiver is not listening,
the response is `409 {"version":1,"code":"not_running","status":"<status>"}`, or `503` with the same body while it
is still starting; retry after `GET /status` reports `ready`.

When the PC changes network, `address` changes. A code issued before the change carries the old address, so
request a new one.

`GET /devices` lists the paired phones that are not revoked, by pairing time; `pairedAt` is in ms since epoch. A
revoked phone can no longer send photos and must pair again. `GET /arrivals` lists the last 30 photos received,
newest first: the file is `<root>/<relativePath>/<filename>`, with `root` as it was when the photo arrived. `POST
/start` and `POST /stop` are the window's start and pause: a failed start answers `200` with `"status":"error"` and
the reason in `error`. Stopping cancels a pending pairing code.

## Building and releasing

In `receiver/` (Node 24, pnpm): `vp check` and `vp test`; `vp run dev` starts the app from the checkout;
`vp run dist` builds this system's packages into `dist/packages/` (`vp run appimage` the AppImage alone,
`vp run install-app` installs it for the current user on Linux). CI (`.github/workflows/receiver.yml`) checks,
tests and starts the app on Linux, Windows and macOS at every push. A `receiver-vX.Y.Z` tag
(`.github/workflows/receiver-release.yml`) builds every package, attaches them to a release with the hand-written
notes from `receiver/docs/releases/vX.Y.Z.md` and a SHA256SUMS, and publishes it without marking it "Latest" (that
stays the Android app's). After a dependency change, `node tools/licenses.ts` updates the bundled licenses.
