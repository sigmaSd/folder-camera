// The desktop receiver without its window: the engine (src/receiver.ts) on the state folder, the window's
// preferences, launch at login, the update notice, and the control API other apps on this PC use
// (app/control.ts). Electron (shell/electron/) puts a window and a tray around it and fills in `shell`; this file
// doesn't know it's there, so tests run it as it is.

import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { durableJson, readJson } from "../src/files.ts";
import { listLanChoices } from "../src/lan.ts";
import { Receiver } from "../src/receiver.ts";
import { autostartEnabled, refreshAutostart, setAutostart } from "./autostart.ts";
import { controlArrival, controlDevice, controlHandler } from "./control.ts";
import { serve } from "./http.ts";
import { checkForUpdate, type Update } from "./updates.ts";

/** What the desktop asks of the program around it (Electron). */
export interface DesktopShell {
  /** A folder picked by the user, starting at `start`; null: cancelled. */
  chooseFolder(start: string): Promise<string | null>;
  /** Show a folder in the system's file manager. */
  openFolder(path: string): Promise<void>;
  /** Bring the window forward: another launch, or an app through the control API. */
  showWindow(): void;
  /** A new version is out: said where the user sees it even with the window hidden. */
  notifyUpdate(update: Update): void;
  /** End the app (Settings → Quit receiver). */
  quit(): void;
  /** A tray icon is there, so closing the window can keep the receiver running. */
  readonly tray: boolean;
}

const noShell: DesktopShell = {
  chooseFolder: () => Promise.resolve(null),
  openFolder: () => Promise.resolve(),
  showWindow: () => {},
  notifyUpdate: () => {},
  quit: () => {},
  tray: false,
};

export interface DesktopOptions {
  /** The state folder: identity, paired phones, receipts, settings (src/state-directory.ts). */
  state: string;
  /** --root, --bind, --host, --port… as on the command line (src/receiver-settings.ts). */
  values: Map<string, string>;
  /** This app's version, shown in the window and compared with releases. */
  version: string;
  /** The program launch at login starts (the AppImage, the .exe…); null: a copy run from the checkout. */
  launcher: string | null;
  /** Whether this copy may look for new versions at all (packaged). */
  updatable: boolean;
  /** How GitHub is asked (tests: a fake one). */
  fetch?: typeof fetch;
}

/** The window's preferences (desktop-settings.json in the state folder, shared with the 1.x receiver). */
interface Preferences {
  version: 1;
  closeToTray: boolean;
  /** Look for new versions (absent in 1.x files: on). */
  updateChecks?: boolean;
}

const DAY = 24 * 60 * 60 * 1000;

export class Desktop {
  readonly options: DesktopOptions;
  shell: DesktopShell = noShell;
  receiver: Receiver;
  initialized = false;
  startupError: string | null = null;
  #preferences: Preferences = { version: 1, closeToTray: false };
  #login = false;
  #update: Update | null = null;
  #control?: { close(): Promise<void> };
  #timers: ReturnType<typeof setInterval>[] = [];
  #closed = false;

  constructor(options: DesktopOptions) {
    this.options = options;
    this.receiver = new Receiver(options.state, options.values);
  }

  get state() {
    return this.options.state;
  }

  /**
   * Open the state folder and start receiving. "elsewhere": another desktop receiver holds the folder and was
   * brought forward instead (this launch should end). A failure leaves `startupError` for the window to show.
   */
  async boot(): Promise<"ready" | "elsewhere" | "failed"> {
    try {
      await this.receiver.init();
      this.initialized = true;
      this.startupError = null;
      this.#preferences =
        (await readJson<Preferences>(join(this.state, "desktop-settings.json"))) ?? this.#preferences;
      await refreshAutostart(this.options.launcher).catch((e: Error) =>
        console.error(`Launch at login: ${e.message}`),
      );
      this.#login = await autostartEnabled();
      await this.receiver.start().catch(() => {}); // shown in the status: no network yet, port taken…
      await this.#serveControl();
      this.#watch();
      return "ready";
    } catch (e) {
      this.startupError = e instanceof Error ? e.message : "Receiver could not start";
      await this.receiver.close().catch(() => {});
      if (this.startupError.includes("in use") && (await this.#activateExisting())) return "elsewhere";
      return "failed";
    }
  }

  /** The network followed (DHCP, another Wi-Fi) and new versions looked for, while the app runs. */
  #watch() {
    if (this.#timers.length) return;
    this.#timers.push(setInterval(() => void this.receiver.refreshNetwork(), 5000));
    if (this.options.updatable) {
      void this.checkUpdate();
      this.#timers.push(setInterval(() => void this.checkUpdate(), DAY));
    }
  }

  /** Look for a new version now (when allowed): the window shows it, and the shell says it once. */
  async checkUpdate() {
    if (!this.options.updatable || this.#preferences.updateChecks === false) return;
    const found = await checkForUpdate(this.options.version, this.options.fetch);
    if (!found || found.version === this.#update?.version) return;
    this.#update = found;
    this.shell.notifyUpdate(found);
  }

  /** The control API: other apps on this PC see and steer the receiver (app/control.ts, docs). */
  async #serveControl() {
    if (this.#control) return;
    const token = randomBytes(32).toString("hex");
    const served = await serve(
      controlHandler(token, {
        activate: () => this.shell.showWindow(),
        pair: async () => (this.initialized ? (await this.receiver.pair()).pairing : null),
        status: () => {
          const s = this.snapshot();
          return {
            version: 1,
            status: s.status,
            error: s.error ?? null,
            address: s.endpoint,
            root: s.root,
            devices: s.devices.length,
            pairing: s.pairing ? { expiresAt: s.pairing.expiresAt } : null,
          };
        },
        devices: () => (this.initialized ? this.receiver.snapshot().devices.map(controlDevice) : []),
        revoke: async (id) => {
          if (!this.initialized || !this.receiver.auth.list().some((d) => d.id === id && !d.revoked))
            return false;
          await this.receiver.revoke(id);
          return true;
        },
        arrivals: () => (this.initialized ? this.receiver.snapshot().recent.map(controlArrival) : []),
        start: async () => {
          if (!this.initialized) throw new Error(this.startupError ?? "Receiver is starting");
          await this.receiver.start();
        },
        stop: async () => {
          if (this.initialized) await this.receiver.stop();
        },
      }),
      { hostname: "127.0.0.1", port: 0 },
    );
    this.#control = served;
    await durableJson(join(this.state, "desktop-instance.json"), { port: served.port, token });
  }

  /** Another desktop receiver holds the state folder: bring its window forward through its control API. */
  async #activateExisting() {
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const other = await readJson<{ port: number; token: string }>(
          join(this.state, "desktop-instance.json"),
        );
        if (
          other &&
          Number.isInteger(other.port) &&
          other.port > 0 &&
          other.port <= 65535 &&
          /^[0-9a-f]{64}$/.test(other.token)
        ) {
          const response = await fetch(`http://127.0.0.1:${other.port}/activate`, {
            method: "POST",
            headers: { Authorization: `Bearer ${other.token}` },
            signal: AbortSignal.timeout(800),
          });
          if (response.ok) return true;
        }
      } catch {
        /* the command-line receiver has no control API; a starting window has none yet */
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return false;
  }

  /** Everything the window shows. */
  snapshot() {
    const receiver = this.initialized
      ? this.receiver.snapshot()
      : {
          version: 1,
          status: this.startupError ? "error" : "starting",
          error: this.startupError,
          root: null,
          bind: null,
          host: null,
          endpoint: null,
          interfaceName: null,
          receiverId: null,
          fingerprint: null,
          active: 0,
          pairing: null,
          qr: null,
          devices: [],
          recent: [],
        };
    return {
      ...receiver,
      initialized: this.initialized,
      autostart: this.#login,
      canAutostart: !!this.options.launcher,
      closeToTray: this.#preferences.closeToTray,
      tray: this.shell.tray,
      appVersion: this.options.version,
      update: this.#update,
      updateChecks: this.options.updatable ? this.#preferences.updateChecks !== false : null,
    };
  }

  get closeToTray() {
    return this.#preferences.closeToTray && this.shell.tray;
  }

  #ready() {
    if (!this.initialized) throw new Error(this.startupError ?? "Receiver is starting");
  }

  async start() {
    this.#ready();
    await this.receiver.start();
  }
  async stop() {
    this.#ready();
    await this.receiver.stop();
  }
  async pair() {
    this.#ready();
    await this.receiver.pair();
  }
  async revoke(id: string) {
    this.#ready();
    await this.receiver.revoke(id);
  }

  /**
   * Receive into `root` from now on. A state folder from before the destination was remembered has none, and
   * the receiver won't guess it (photos could go somewhere new): the first folder chosen starts it.
   */
  async setRoot(root: string) {
    if (this.initialized) return void (await this.receiver.setRoot(root));
    this.options.values.set("--root", root);
    this.receiver = new Receiver(this.state, this.options.values);
    if ((await this.boot()) !== "ready") throw new Error(this.startupError ?? "Receiver could not start");
  }

  /** Ask the user for a folder (the system's dialog) and receive into it. */
  async chooseFolder() {
    const start = this.initialized
      ? this.receiver.settings.root
      : (process.env.HOME ?? process.env.USERPROFILE ?? "/");
    const chosen = await this.shell.chooseFolder(start);
    if (chosen) await this.setRoot(chosen);
  }

  async openFolder() {
    this.#ready();
    await this.shell.openFolder(this.receiver.settings.root);
  }

  async setAutostart(enabled: boolean) {
    await setAutostart(enabled, this.options.launcher);
    this.#login = await autostartEnabled();
  }

  async #savePreferences(change: Partial<Preferences>) {
    this.#ready();
    const next = { ...this.#preferences, ...change };
    await durableJson(join(this.state, "desktop-settings.json"), next);
    this.#preferences = next;
  }

  async setCloseToTray(enabled: boolean) {
    if (!this.shell.tray) throw new Error("There is no tray icon to return from.");
    await this.#savePreferences({ closeToTray: enabled });
  }

  async setUpdateChecks(enabled: boolean) {
    await this.#savePreferences({ updateChecks: enabled });
    if (!enabled) this.#update = null;
    else void this.checkUpdate();
  }

  /** The addresses the receiver may listen on, for the window to offer. */
  networks() {
    return listLanChoices();
  }

  async setNetwork(bind: string, host: string) {
    this.#ready();
    await this.receiver.setNetwork(bind, host);
  }

  /** Stop receiving and let the state folder go (another receiver may take it). */
  async close() {
    if (this.#closed) return;
    this.#closed = true;
    for (const timer of this.#timers) clearInterval(timer);
    await this.receiver.close().catch(() => {});
    if (this.#control) {
      await this.#control.close().catch(() => {});
      await rm(join(this.state, "desktop-instance.json"), { force: true });
    }
  }
}
