// The receiver's window: the window server's page (app/server.ts). Locked down: no Node in the page,
// Chromium's sandbox, navigation only within the server, other links in the system browser. Its size and
// place are remembered (userData/window.json).

import { app, BrowserWindow, screen, shell } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { contextMenu } from "./menu.ts";

/**
 * No system title bar: the page's top bar takes its place (app/ui/style.css .topbar, dragged to move the
 * window), with the window's buttons drawn over its right end in its colours (--paper, --ink). macOS keeps its
 * own buttons, on the left.
 */
const TOPBAR_HEIGHT = 48; // the bar without its 1px bottom line, left visible under the buttons
const titleBar = { color: "#f5f4ef", symbolColor: "#20352f", height: TOPBAR_HEIGHT };
const BACKGROUND = "#f5f4ef"; // the page's --paper, behind it while it loads: no flash

interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
  maximized?: boolean;
}

const placeFile = () => join(app.getPath("userData"), "window.json");

/** Where the window was last time, if that's still on a screen. */
function lastPlace(): Place | undefined {
  let p: Place;
  try {
    p = JSON.parse(readFileSync(placeFile(), "utf8")) as Place;
  } catch {
    return undefined;
  }
  const area = screen.getDisplayMatching(p).workArea;
  const visible =
    p.x < area.x + area.width - 100 &&
    p.x + p.width > area.x + 100 &&
    p.y >= area.y - 20 &&
    p.y < area.y + area.height - 100;
  return visible ? p : undefined;
}

function remember(win: BrowserWindow) {
  try {
    writeFileSync(placeFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
  } catch {
    /* not worth failing for */
  }
}

/** The window on `origin`; shown once its page is drawn, unless `hidden` (started at login, to the tray). */
export function createWindow(origin: string, icon: string, hidden: boolean): BrowserWindow {
  const place = lastPlace();
  const win = new BrowserWindow({
    title: "Folder Camera Receiver",
    width: 1100,
    height: 840,
    minWidth: 380,
    minHeight: 420,
    ...(place ? { x: place.x, y: place.y, width: place.width, height: place.height } : {}),
    icon,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    ...(process.platform === "darwin" ? {} : { titleBarOverlay: titleBar }),
    backgroundColor: BACKGROUND,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (place?.maximized) win.maximize();
  if (!hidden) win.once("ready-to-show", () => win.show());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keep = () => {
    clearTimeout(timer);
    timer = setTimeout(() => !win.isDestroyed() && remember(win), 500);
  };
  for (const event of ["resize", "move", "maximize", "unmaximize"] as const) win.on(event as "resize", keep);

  const wc = win.webContents;
  const ours = (url: string) => url === origin || url.startsWith(`${origin}/`);
  const external = (url: string) => url.startsWith("https://") && void shell.openExternal(url);
  wc.setWindowOpenHandler(({ url }) => {
    if (!ours(url)) external(url); // a link in Settings, the update's release page
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    if (ours(url)) return;
    e.preventDefault();
    external(url);
  });
  wc.on("context-menu", (_e, params) => contextMenu(wc, params)?.popup({ window: win }));
  void win.loadURL(`${origin}/`);
  return win;
}

/** Bring the window forward. */
export function focus(win: BrowserWindow | undefined) {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
