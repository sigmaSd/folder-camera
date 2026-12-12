// Folder Camera Receiver in Electron: the desktop receiver (app/desktop.ts) with its window (app/server.ts's
// page, shell/electron/windows.ts) and a tray icon. Electron's own Node runs everything in this process; all the
// Electron code is in this folder, and the rest doesn't know it's there.
//
//   --background         start hidden behind the tray icon (launch at login)
//   --headless           no window and no tray: other apps steer it through the control API (app/control.ts).
//                        With no display (Linux), add Chromium's --ozone-platform=headless: see below
//   --exit-with-stdin    quit when the program that started this one closes our stdin (it quit or crashed)
//   --smoke              start, check the receiver and the window are ready, quit (CI); needs --state, --root
//                        and --bind 127.0.0.1
//   --state DIR --root DIR --bind auto|IP --host ip|NAME --port N    as on the command line (app/cli.ts)
//   --dev                print the window's address with its key, to open the page in a browser
// FOLDER_CAMERA_RECEIVER_USERDATA moves Electron's own files (tests: never the real window place).

import {
  app,
  dialog,
  Menu,
  nativeImage,
  Notification,
  session,
  shell,
  Tray,
  type BrowserWindow,
} from "electron";
import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Desktop } from "../../app/desktop.ts";
import { cookieName } from "../../app/guard.ts";
import { serveWindow } from "../../app/server.ts";
import { stateDirectory } from "../../src/state-directory.ts";
import { appMenu } from "./menu.ts";
import { createWindow, focus } from "./windows.ts";

/** The application's files: the checkout, or the package — this file is dist/app/electron.mjs in both. */
const APP_DIR = fileURLToPath(new URL("../../", import.meta.url));
const ICON = join(APP_DIR, "app", "icon.png");

const VALUE_OPTIONS = ["--state", "--root", "--bind", "--host", "--port"];
const FLAGS = ["--background", "--headless", "--exit-with-stdin", "--smoke", "--dev"];

/** Our options among the program's arguments (Chromium's own switches, and a file the desktop passes, are left). */
function options(args: string[]) {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    if (VALUE_OPTIONS.includes(args[i])) {
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(`${args[i]} needs a value`);
      values.set(args[i], args[++i]);
    } else if (FLAGS.includes(args[i])) flags.add(args[i]);
  }
  return { values, flags };
}

const { values, flags } = options(process.argv.slice(app.isPackaged ? 1 : 2));
const headless = flags.has("--headless");
if (
  flags.has("--smoke") &&
  (!values.has("--state") || !values.has("--root") || values.get("--bind") !== "127.0.0.1")
) {
  console.error("--smoke needs an isolated --state and --root, and --bind 127.0.0.1");
  process.exit(2);
}

if (process.env.FOLDER_CAMERA_RECEIVER_USERDATA)
  app.setPath("userData", process.env.FOLDER_CAMERA_RECEIVER_USERDATA);
// Chromium's own log lines: only fatal ones in the package (GNOME's Wayland writes one every few frames).
if (app.isPackaged) app.commandLine.appendSwitch("log-level", "3");
// No window at all. Chromium still connects to a display at start unless the command line itself says
// --ozone-platform=headless: Electron reads that switch before this file runs, so appending it here is too late.
// With no display either (a server, a CI runner), Chromium would crash at start: say what to add instead.
if (headless) {
  app.disableHardwareAcceleration(); // nothing is drawn: no GPU process
  const runtime = process.env.XDG_RUNTIME_DIR;
  const display =
    process.env.DISPLAY || process.env.WAYLAND_DISPLAY || (runtime && existsSync(join(runtime, "wayland-0")));
  if (
    process.platform === "linux" &&
    !display &&
    !process.argv.some((a) => a === "--ozone-platform=headless")
  ) {
    console.error("No display: start the headless receiver with --ozone-platform=headless too.");
    process.exit(2);
  }
}

/** The state folder, as the command-line receiver finds it (and the 1.x macOS receiver's, if that's in use). */
function statePath() {
  const state = stateDirectory(values.get("--state"), {
    platform: process.platform,
    home: process.env.HOME,
    xdgStateHome: process.env.XDG_STATE_HOME,
    localAppData: process.env.LOCALAPPDATA,
  });
  const legacy = join(homedir(), ".local", "state", "folder-camera");
  if (process.platform === "darwin" && !values.has("--state") && existsSync(join(legacy, "identity.json"))) {
    return legacy;
  }
  return state;
}

/** The main process's output in userData/journal.log (restarted past 5 MB): a desktop app's stderr goes
 *  nowhere anyone looks. Still printed too, from a terminal. */
function journal() {
  const path = join(app.getPath("userData"), "journal.log");
  let big = false;
  try {
    big = statSync(path).size > 5_000_000;
  } catch {
    /* none yet */
  }
  mkdirSync(app.getPath("userData"), { recursive: true });
  const out = createWriteStream(path, { flags: big ? "w" : "a" });
  out.write(`\n--- ${new Date().toISOString()} Folder Camera Receiver ${app.getVersion()}\n`);
  for (const level of ["log", "warn", "error"] as const) {
    const print = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      out.write(`${args.map((a) => (a instanceof Error ? (a.stack ?? a.message) : String(a))).join(" ")}\n`);
      print(...args);
    };
  }
}

/** The program launch at login starts: the AppImage, or the installed executable; none from the checkout. */
function launcher() {
  if (!app.isPackaged) return null;
  return process.env.APPIMAGE || process.execPath;
}

function trayIcon() {
  const image = nativeImage.createFromPath(ICON);
  return image.resize({ width: process.platform === "linux" ? 22 : 16 });
}

let desktop: Desktop | undefined;
let win: BrowserWindow | undefined;
let tray: Tray | undefined;
let closed = false;

/** Quit: the receiver first lets the state folder go (a receipt being written finishes), then the app. */
function quit(code = 0) {
  process.exitCode = code;
  app.quit();
}
app.on("before-quit", (e) => {
  if (closed) return;
  e.preventDefault();
  const done = () => {
    closed = true;
    tray?.destroy();
    app.exit(typeof process.exitCode === "number" ? process.exitCode : 0);
  };
  setTimeout(done, 5000); // stuck: don't keep the user waiting
  void (desktop?.close() ?? Promise.resolve()).finally(done);
});

async function main() {
  journal();
  Menu.setApplicationMenu(appMenu());
  const ses = session.defaultSession;
  const allowed = new Set(["notifications"]);
  ses.setPermissionRequestHandler((_wc, permission, done) => done(allowed.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));

  if (!headless) {
    try {
      tray = new Tray(trayIcon());
      tray.setToolTip("Folder Camera Receiver");
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: "Open receiver", click: () => focus(win) },
          { label: "Quit receiver", click: () => quit() },
        ]),
      );
      tray.on("click", () => focus(win));
    } catch (e) {
      console.warn(`No tray icon: ${(e as Error).message}`);
      tray = undefined;
    }
  }

  desktop = new Desktop({
    state: statePath(),
    values,
    version: app.getVersion(),
    launcher: launcher(),
    updatable: app.isPackaged && !flags.has("--smoke") && !process.env.FOLDER_CAMERA_RECEIVER_NO_UPDATES,
  });
  desktop.shell = {
    async chooseFolder(start) {
      const options: Electron.OpenDialogOptions = {
        title: "Choose a folder for Folder Camera photos",
        defaultPath: start,
        properties: ["openDirectory", "createDirectory"],
      };
      const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
      return r.canceled ? null : (r.filePaths[0] ?? null);
    },
    async openFolder(path) {
      const error = await shell.openPath(path);
      if (error) throw new Error(error);
    },
    showWindow: () => focus(win),
    notifyUpdate(update) {
      console.log(`Folder Camera Receiver ${update.version} is out: ${update.url}`);
      if (headless || !Notification.isSupported()) return;
      const note = new Notification({
        title: `Folder Camera Receiver ${update.version} is out`,
        body: "Click to see what's new and download it.",
        icon: ICON,
      });
      note.on("click", () => void shell.openExternal(update.url));
      note.show();
    },
    quit: () => quit(),
    tray: !!tray,
  };

  const started = await desktop.boot();
  if (started === "elsewhere") return quit(); // its window was brought forward
  if (headless && started === "failed") {
    console.error(desktop.startupError ?? "Receiver could not start"); // nobody would see it otherwise
    return quit(1);
  }

  if (!headless) {
    const portFile = join(app.getPath("userData"), "window-port");
    const saved = Number(existsSync(portFile) ? readFileSync(portFile, "utf8") : "") || null;
    const served = await serveWindow(desktop, join(APP_DIR, "app", "ui", "dist"), saved);
    if (served.port !== saved) writeFileSync(portFile, String(served.port));
    await ses.cookies.set({
      url: served.origin,
      name: cookieName(served.port),
      value: served.secret,
      httpOnly: true,
      sameSite: "strict",
    });
    if (flags.has("--dev")) console.log(`Window: ${served.origin}/?k=${served.secret}`);
    win = createWindow(served.origin, ICON, flags.has("--background") && !!tray);
    win.on("close", (e) => {
      if (closed || !desktop?.closeToTray) return quit();
      e.preventDefault(); // keep receiving, behind the tray icon
      win?.hide();
    });
  }

  if (flags.has("--smoke")) await smoke();
}

/** CI: the receiver listens, and the window (if any) drew its ready state. */
async function smoke() {
  const state = desktop!.snapshot();
  if (state.status !== "ready") {
    console.error(`SMOKE FAIL: receiver not ready: ${state.error ?? state.status}`);
    return quit(1);
  }
  if (win) {
    let drawn = false;
    for (let attempt = 0; attempt < 80 && !drawn; attempt++) {
      drawn = await win.webContents
        .executeJavaScript("document.getElementById('status-title')?.textContent")
        .then((text) => text === "Ready to receive")
        .catch(() => false);
      if (!drawn) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!drawn) {
      console.error("SMOKE FAIL: the window did not show the ready state");
      return quit(1);
    }
  }
  console.log(
    `SMOKE PASS: ${win ? "window, " : "headless, "}control API and receiver on ${state.endpoint}; ${process.platform}-${process.arch}`,
  );
  setTimeout(() => quit(), 500);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => quit());
if (flags.has("--exit-with-stdin")) {
  // owned by the app that started it: when that app's end of stdin closes (it quit, crashed or was killed)
  process.stdin.on("end", () => quit());
  process.stdin.on("error", () => quit());
  process.stdin.resume();
}

if (!app.requestSingleInstanceLock()) app.quit(); // one receiver: a second launch brings the first forward
else {
  app.on("second-instance", () => focus(win));
  app.on("window-all-closed", () => {}); // closing to the tray keeps it running; quit() ends it
  app
    .whenReady()
    .then(main)
    .catch((e: Error) => {
      console.error(e);
      if (!headless)
        dialog.showErrorBox("Folder Camera Receiver", `The receiver could not start: ${e.message}`);
      quit(1);
    });
}
