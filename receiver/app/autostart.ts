// Launch at login, the system's own way: an autostart .desktop file on Linux, a LaunchAgent on macOS, the Run
// key on Windows. The same files and key as the 1.x receiver, so a choice made there carries over; each starts
// `<the app> --background` (the window stays hidden behind the tray icon).

import { execFile } from "node:child_process";
import { lstat, mkdir, open, readFile, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { noLinks, syncDirectory } from "../src/files.ts";
import { privateMode } from "../src/platform.ts";
import { isNotFound } from "../src/runtime.ts";

const RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const NAME = "FolderCameraReceiver";

function run(program: string, args: string[]) {
  return new Promise<{ ok: boolean; out: string }>((resolve) => {
    execFile(program, args, { windowsHide: true }, (error, stdout) => resolve({ ok: !error, out: stdout }));
  });
}

function startupPath(platform = process.platform, env = process.env) {
  return platform === "darwin"
    ? join(homedir(), "Library", "LaunchAgents", "io.github.sigmasd.foldercamera.receiver.plist")
    : join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "autostart", "folder-camera-receiver.desktop");
}

const plain = (path: string) => isAbsolute(path) && ![...path].some((c) => c.codePointAt(0)! < 32);

/** What the system starts at login for `app`. */
export function startupEntry(app: string, platform = process.platform): string {
  if (platform === "darwin") {
    const xml = (value: string) =>
      value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
    return `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>io.github.sigmasd.foldercamera.receiver</string><key>ProgramArguments</key><array><string>${xml(app)}</string><string>--background</string></array><key>RunAtLoad</key><true/></dict></plist>`;
  }
  // the Exec key's quoting (Desktop Entry spec): \ " ` $ escaped inside the quotes, % doubled
  const quoted = app
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("`", "\\`")
    .replaceAll("$", "\\$")
    .replaceAll("%", "%%");
  return `[Desktop Entry]\nType=Application\nName=Folder Camera Receiver\nExec="${quoted}" --background\nTerminal=false\nX-GNOME-Autostart-enabled=true\n`;
}

export async function autostartEnabled(): Promise<boolean> {
  if (process.platform === "win32") return (await run("reg.exe", ["query", RUN_KEY, "/v", NAME])).ok;
  return await lstat(startupPath()).then(
    (info) => info.isFile() && !info.isSymbolicLink(),
    () => false,
  );
}

/**
 * Turn launch at login on (for `app`, the program to start: the AppImage, the .exe…) or off. null: this copy
 * can't be started at login (from the checkout).
 */
export async function setAutostart(enabled: boolean, app: string | null) {
  if (enabled && (!app || !plain(app)))
    throw new Error("Install the receiver before enabling launch at login.");
  if (process.platform === "win32") {
    const result = await run(
      "reg.exe",
      enabled
        ? ["add", RUN_KEY, "/v", NAME, "/t", "REG_SZ", "/d", `"${app}" --background`, "/f"]
        : ["delete", RUN_KEY, "/v", NAME, "/f"],
    );
    if (!result.ok && (enabled || (await autostartEnabled()))) {
      throw new Error("Windows could not update launch-at-login settings.");
    }
    return;
  }
  const path = startupPath();
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await noLinks(dirname(path));
  try {
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile()) throw new Error("Unsafe startup setting");
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
  if (!enabled) {
    await rm(path, { force: true });
    await syncDirectory(dirname(path));
    return;
  }
  const file = await open(path, "w", 0o600);
  try {
    await file.writeFile(startupEntry(app!));
    await file.sync();
  } finally {
    await file.close();
  }
  await privateMode(path, 0o600);
  await syncDirectory(dirname(path));
}

/**
 * At each start: an entry written by an older install points at a program that may be gone (an AppImage
 * moved, the 1.x receiver replaced): point it at this one. Nothing changes when it's off or already right.
 */
export async function refreshAutostart(app: string | null) {
  if (!app || !plain(app) || !(await autostartEnabled())) return;
  if (process.platform === "win32") {
    const current = await run("reg.exe", ["query", RUN_KEY, "/v", NAME]);
    if (current.out.includes(`"${app}" --background`)) return;
  } else if ((await readFile(startupPath(), "utf8").catch(() => "")) === startupEntry(app)) return;
  await setAutostart(true, app);
}
