import { join, resolve } from "node:path";
import { Auth, type Pairing } from "./auth.ts";
import { PhotoStore } from "./store.ts";
import { handler } from "./server.ts";
import { certificate } from "./tls.ts";
import { durableJson, names, noLinks, readJson, Serial } from "./files.ts";
import { privateMode } from "./platform.ts";
import { detectLanAddress, type LanAddress, networkAction } from "./lan.ts";
import { listenWithFallbackAsync } from "./listen.ts";
import { lstat, mkdir } from "node:fs/promises";
import { isNotFound, lockState, serveTls, type StateLock, type TlsListener } from "./runtime.ts";
import {
  integerOption,
  type ReceiverSettings,
  receiverSettings,
  validBind,
  validHost,
} from "./receiver-settings.ts";
import { localIp, type Receipt } from "./validation.ts";
import QRCode from "qrcode";
export interface Arrival extends Receipt {
  root: string;
}
export class Receiver {
  readonly auth: Auth;
  settings!: ReceiverSettings;
  private lock?: StateLock;
  private server?: TlsListener;
  private store?: PhotoStore;
  private mutations = new Serial();
  private saveActivity = new Serial();
  private recent: Arrival[] = [];
  private active = 0;
  private status = "stopped";
  private wanted = false;
  private refreshing = false;
  private error: string | null = null;
  private pairing: Pairing | null = null;
  private qr: string | null = null;
  address: string | null = null;
  /** The IP the listener is bound to, compared with each new detection. */
  private bound: string | null = null;
  fingerprint: string | null = null;
  interfaceName: string | null = null;
  readonly state: string;
  private values: Map<string, string>;
  private detect: () => Promise<LanAddress>;
  constructor(
    state: string,
    values = new Map<string, string>(),
    detect: () => Promise<LanAddress> = detectLanAddress,
  ) {
    this.state = state;
    this.values = values;
    this.detect = detect;
    this.auth = new Auth(state);
  }
  async init(management = false) {
    await mkdir(this.state, { recursive: true, mode: 0o700 });
    await noLinks(this.state);
    await privateMode(this.state, 0o700);
    const path = join(this.state, "process.lock");
    try {
      const info = await lstat(path);
      if (info.isSymbolicLink() || !info.isFile()) {
        throw new Error("Unsafe state lock");
      }
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
    const lock = await lockState(path);
    if (!lock) {
      throw new Error("Receiver state is in use; stop the running receiver before offline management.");
    }
    this.lock = lock;
    await this.auth.init();
    if (management) return;
    const saved = await readJson<ReceiverSettings>(join(this.state, "receiver-config.json"));
    this.settings = receiverSettings(this.values, saved);
    new PhotoStore(this.settings.root, this.state, this.auth.receiverId);
    if (!saved && !this.values.has("--root")) {
      for (const name of ["receipts", "journals"]) {
        try {
          for (const entry of await names(join(this.state, name))) {
            if (entry.endsWith(".json")) {
              throw new Error(
                "Existing uploads from an older receiver were found. Start once with --root YOUR_EXISTING_PHOTO_FOLDER; it will be remembered automatically.",
              );
            }
          }
        } catch (e) {
          if (!isNotFound(e)) throw e;
        }
      }
    }
    this.recent = (await readJson<Arrival[]>(join(this.state, "activity.json"))) ?? [];
  }
  snapshot() {
    if (
      this.pairing &&
      (this.pairing.expiresAt <= Date.now() ||
        this.auth.list().some((d) => !d.revoked && d.createdAt >= this.pairing!.expiresAt - 300_000))
    ) {
      this.pairing = null;
      this.qr = null;
    }
    return {
      version: 1,
      status: this.status,
      error: this.error,
      root: this.settings?.root ?? null,
      /** The network preferences: "auto" or an IP; "ip" or a host name (ReceiverSettings). */
      bind: this.settings?.bind ?? null,
      host: this.settings?.host ?? null,
      endpoint: this.address,
      interfaceName: this.interfaceName,
      receiverId: this.auth.receiverId,
      fingerprint: this.fingerprint,
      active: this.active,
      pairing: this.pairing,
      qr: this.qr,
      devices: this.auth.list().filter((d) => !d.revoked),
      recent: this.recent,
    };
  }
  start() {
    this.wanted = true;
    return this.mutations.run(() => this.startInner());
  }
  private async startInner() {
    if (this.server) return this.snapshot();
    this.status = "starting";
    this.error = null;
    try {
      const lan = this.settings.bind === "auto" ? await this.detect() : null;
      const bind = lan?.address ?? this.settings.bind;
      if (!localIp(bind)) {
        throw new Error("Connect to a private Wi-Fi or Ethernet network to receive photos.");
      }
      const tls = await certificate(this.state, bind);
      this.store = new PhotoStore(
        this.settings.root,
        this.state,
        this.auth.receiverId,
        integerOption("--max-mib", this.values.get("--max-mib"), 64, 1, 256) * 1024 * 1024,
        integerOption("--timeout-seconds", this.values.get("--timeout-seconds"), 240, 10, 600) * 1000,
      );
      await this.store.init();
      this.store.onCommitted = (receipt) => {
        this.recent = [
          { ...receipt, root: this.settings.root },
          ...this.recent.filter((r) => r.photoId !== receipt.photoId),
        ].slice(0, 30);
        this.saveActivity
          .run(() => durableJson(join(this.state, "activity.json"), this.recent))
          .catch(() => {});
      };
      const serve = handler(
        this.auth,
        this.store,
        integerOption("--concurrency", this.values.get("--concurrency"), 2, 1, 8),
        (delta) => {
          this.active += delta;
        },
      );
      let ready = false;
      const { server, port } = await listenWithFallbackAsync(
        this.settings.port,
        this.values.has("--port"),
        (port) =>
          serveTls({ hostname: bind, port, cert: tls.cert, key: tls.key }, (request) =>
            ready ? serve(request) : Promise.resolve(new Response("Receiver starting", { status: 503 })),
          ),
      );
      this.server = server;
      this.settings.port = port;
      await durableJson(join(this.state, "receiver-config.json"), this.settings);
      // what phones are given: the host name chosen, else the address listened on
      const host =
        this.settings.host === "ip" ? (bind.includes(":") ? `[${bind}]` : bind) : this.settings.host;
      this.address = `https://${host}:${port}`;
      this.bound = bind;
      this.fingerprint = tls.fingerprint;
      this.interfaceName = lan?.interfaceName ?? null;
      ready = true;
      this.status = "ready";
      if (!this.auth.list().some((d) => !d.revoked)) await this.pairInner();
      return this.snapshot();
    } catch (e) {
      if (this.server) await this.server.shutdown().catch(() => {});
      this.server = undefined;
      this.status = "error";
      this.error = e instanceof Error ? e.message : "Receiver could not start";
      throw e;
    }
  }
  stop() {
    this.wanted = false;
    return this.mutations.run(() => this.stopInner());
  }
  private async stopInner() {
    this.status = "pausing";
    const server = this.server;
    this.server = undefined;
    this.bound = null;
    // The listener closes at once; do not let a stalled transfer on a vanished network block a restart.
    if (server) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([server.shutdown(), new Promise((resolve) => (timer = setTimeout(resolve, 5000)))]);
      clearTimeout(timer);
    }
    await this.auth.cancelPairing();
    this.pairing = null;
    this.qr = null;
    this.active = 0;
    this.status = "stopped";
    return this.snapshot();
  }
  pair() {
    return this.mutations.run(() => this.pairInner());
  }
  private async pairInner() {
    if (!this.server || !this.address || !this.fingerprint) {
      throw new Error("Start the receiver before pairing a phone.");
    }
    this.pairing = await this.auth.startPairing(this.address, this.fingerprint);
    this.qr = await QRCode.toString(JSON.stringify(this.pairing), {
      type: "svg",
      margin: 1,
      color: { dark: "#162e29", light: "#ffffff" },
    });
    return this.snapshot();
  }
  revoke(id: string) {
    return this.mutations.run(async () => {
      await this.auth.revoke(id);
      return this.snapshot();
    });
  }
  setRoot(root: string) {
    return this.mutations.run(async () => {
      const chosen = resolve(root);
      new PhotoStore(chosen, this.state, this.auth.receiverId);
      const wasRunning = !!this.server;
      await this.stopInner();
      await this.store?.bindLegacyDestinations();
      const old = this.settings;
      try {
        const changed = { ...old, root: chosen };
        await durableJson(join(this.state, "receiver-config.json"), changed);
        this.settings = changed;
        if (wasRunning) await this.startInner();
      } catch (e) {
        this.settings = old;
        await durableJson(join(this.state, "receiver-config.json"), old);
        if (wasRunning) await this.startInner().catch(() => {});
        throw e;
      }
      return this.snapshot();
    });
  }
  /**
   * Change the network: `bind` "auto" or one of the PC's private IPs, `host` "ip" or a local host name given to
   * phones instead of the IP. Saved, and the listener restarted on it if it was running. Paired phones keep the
   * address they paired with: a new host or IP means scanning a new code (or updating it in the phone app).
   */
  setNetwork(bind: string, host: string) {
    return this.mutations.run(async () => {
      if (!validBind(bind)) {
        throw new Error("Choose automatic or one of this computer's private addresses.");
      }
      if (!validHost(host)) {
        throw new Error("Enter a local host name such as pc.home.lan, or leave it empty to use the address.");
      }
      const wasRunning = !!this.server;
      await this.stopInner();
      const old = this.settings;
      const changed = { ...old, bind, host };
      // the command line's --bind / --host would win again at the next start
      this.values.delete("--bind");
      this.values.delete("--host");
      await durableJson(join(this.state, "receiver-config.json"), changed);
      this.settings = changed;
      if (wasRunning) await this.startInner().catch(() => {});
      return this.snapshot();
    });
  }
  /** Refresh the local listener after DHCP/network changes without replacing identity. */
  async refreshNetwork() {
    if (!this.wanted || this.refreshing || this.settings.bind !== "auto") {
      return;
    }
    this.refreshing = true;
    try {
      await this.mutations.run(async () => {
        if (!this.wanted) return;
        const lan = await this.detect().catch(() => null);
        const action = networkAction(this.server ? this.bound : null, lan?.address ?? null);
        if (action === "lost") {
          if (this.server) await this.stopInner();
          this.status = "error";
          this.error = "Connect to Wi-Fi or Ethernet to receive photos.";
        } else if (action === "restart") {
          // Same certificate and identity: phones pin the fingerprint, not the address.
          await this.stopInner();
          await this.startInner().catch(() => {});
        }
      });
    } finally {
      this.refreshing = false;
    }
  }
  async close() {
    // A failed duplicate-instance initialization never owns this profile.
    if (!this.lock) return;
    try {
      await this.stop();
      await this.saveActivity.run(() => Promise.resolve());
    } finally {
      if (this.lock) {
        await this.lock.release();
        this.lock = undefined;
      }
    }
  }
}
