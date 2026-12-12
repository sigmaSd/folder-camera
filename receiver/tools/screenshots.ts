// Screenshots of the receiver's window, for the README, the website and the release notes: Electron offscreen
// (no window shown), at 2× for sharp text. The app runs on sample data (scratch folders, tools/sample-data.ts),
// started with --dev, which prints the window's link; this opens it.
//   electron tools/screenshots.ts '<link with ?k=…>' <out-dir> <prefix>
// Only the page is captured, not the window's buttons around it. The scratch folders' paths and the loopback
// address are rewritten to plausible ones in the page first. Edit SHOTS for the release at hand.
// No top-level await before app is ready: Electron's ESM entry would hang (app.whenReady().then(main)).

import { app, BrowserWindow } from "electron";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

interface Shot {
  name: string;
  /** A script run in the page first (open a dialog…). */
  before?: string;
  /** A script run once the page stopped refreshing itself, right before the capture. */
  after?: string;
}
const SHOTS: Shot[] = [
  { name: "window" },
  {
    name: "settings",
    // sample addresses, not this computer's
    before: `document.getElementById("settings-button").click();
      setTimeout(() => {
        const s = document.getElementById("bind");
        s.replaceChildren();
        for (const [v, t] of [["auto", "Automatic (now wlan0)"], ["192.168.1.20", "192.168.1.20 — wlan0"],
          ["10.8.0.2", "10.8.0.2 — wg0 (VPN or virtual)"]]) {
          const o = document.createElement("option"); o.value = v; o.textContent = t; s.append(o);
        }
        s.value = "auto";
        document.getElementById("host").value = "pc.home.lan";
      }, 600);`,
    // as a packaged copy shows them (this one runs from the checkout); after the page stopped refreshing
    after: `for (const id of ["autostart-setting", "updates-setting"]) document.getElementById(id).hidden = false;
      document.getElementById("update-checks").checked = true;`,
  },
];
const WIDTH = 1100,
  HEIGHT = 840,
  ZOOM = 2;
const SCRATCH = tmpdir(); // where the sample data lives ($TMPDIR)

const [link, out, prefix = ""] = process.argv.slice(2);
if (!link?.includes("?k=") || !out) {
  console.error("usage: electron tools/screenshots.ts '<link printed by --dev>' <out-dir> [prefix]");
  process.exit(2);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The scratch folder shown as a home folder, the loopback address as a LAN one; and no more refreshes. */
const disguise = `(() => {
  const swap = (t) => t.replace(/${SCRATCH.replaceAll("/", "\\/")}\\/[^/\\s]*\\//g, "/home/alex/")
    .replaceAll("127.0.0.1", "192.168.1.20");
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode()); ) n.nodeValue = swap(n.nodeValue);
  for (const o of document.querySelectorAll("option")) o.textContent = swap(o.textContent);
  for (let i = 1; i < 10000; i++) clearInterval(i);
})()`;

async function main() {
  mkdirSync(out, { recursive: true });
  const win = new BrowserWindow({
    show: false,
    width: WIDTH * ZOOM,
    height: HEIGHT * ZOOM,
    webPreferences: { offscreen: true, zoomFactor: ZOOM, sandbox: true, contextIsolation: true },
  });
  win.setContentSize(WIDTH * ZOOM, HEIGHT * ZOOM); // the constructor clamps the size to the screen's
  for (const shot of SHOTS) {
    await win.loadURL(link); // the ?k= key becomes the guard's cookie in this session
    await sleep(2000); // state loaded, QR drawn
    if (shot.before) {
      await win.webContents.executeJavaScript(shot.before);
      await sleep(1000);
    }
    await win.webContents.executeJavaScript(disguise);
    if (shot.after) await win.webContents.executeJavaScript(shot.after);
    await sleep(300);
    const image = await win.webContents.capturePage();
    const file = join(out, `${prefix}${shot.name}.jpg`);
    writeFileSync(file, image.toJPEG(88));
    console.log(file);
  }
  app.quit();
}

app
  .whenReady()
  .then(main)
  .catch((e: Error) => {
    console.error(e);
    app.exit(1);
  });
