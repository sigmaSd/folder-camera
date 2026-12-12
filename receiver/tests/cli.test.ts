// The command-line receiver (app/cli.ts) as a person runs it: a real process, real HTTPS on the LAN or loopback,
// the phone's requests, then stopped and started again with no flags. Development fixture photo only.

import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vite-plus/test";
import { detectLanAddress } from "../src/lan.ts";
import { stateDirectory } from "../src/state-directory.ts";
import { assert, call, jpeg, meta, setup } from "./helpers.ts";

const CLI = fileURLToPath(new URL("../app/cli.ts", import.meta.url));

/** Every system's home and state variables, in a scratch folder: where the receiver keeps its state by default. */
function defaultState(temp: string) {
  const env = {
    HOME: join(temp, "home"),
    XDG_STATE_HOME: join(temp, "state-home"),
    LOCALAPPDATA: join(temp, "local-app-data"),
  };
  const state = stateDirectory(undefined, {
    home: env.HOME,
    xdgStateHome: env.XDG_STATE_HOME,
    localAppData: env.LOCALAPPDATA,
    platform: process.platform,
  });
  return { env, state };
}

interface Started {
  process: ChildProcess;
  address: string;
  pairing: { endpoint: string; receiverId: string } | null;
}

/** Start the CLI and wait for its banner (and, with a pairing expected, the payload line). */
function start(args: string[], env: Record<string, string>, pairing: boolean): Promise<Started> {
  const child = spawn(process.execPath, [CLI, ...args], { env: { ...process.env, ...env } });
  return new Promise((resolve, reject) => {
    let out = "",
      err = "";
    child.stderr.on("data", (b: Buffer) => (err += b));
    const failed = (code: number | null) => reject(new Error(`CLI exited (${code}): ${err}`));
    child.once("exit", failed);
    const read = (b: Buffer) => {
      out += b;
      const address = out.match(/^Address: (\S+)/m)?.[1];
      const payload = out.match(/^(\{"version".*\})$/m)?.[1];
      if (!address || !/^Pairing: /m.test(out) || (pairing && !payload)) return;
      // once: more output (the QR) follows, and must not touch the listeners stop() adds
      child.stdout.off("data", read);
      child.stdout.resume(); // the rest is read and dropped, so the process never blocks on a full pipe
      child.off("exit", failed);
      resolve({ process: child, address, pairing: payload ? JSON.parse(payload) : null });
    };
    child.stdout.on("data", read);
  });
}

/** Stop the CLI: SIGTERM, which it handles by closing cleanly (Windows has no signals: it ends at once there). */
function stop(child: ChildProcess): Promise<number | null> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve(child.exitCode);
    child.once("exit", (code) => resolve(code));
    child.kill("SIGTERM");
  });
}

const run = (args: string[], env: Record<string, string>) =>
  spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, ...env }, encoding: "utf8" });

const upload = (address: string, ca: string, token: string, m: ReturnType<typeof meta>) =>
  call(`${address}/v1/photos/${m.photoId}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "image/jpeg",
      "X-FolderCamera-Metadata": Buffer.from(JSON.stringify(m)).toString("base64url"),
    },
    body: jpeg,
    ca,
  });

test("CLI: pairs, receives, refuses offline management while running, remembers its settings, revokes, and won't guess a legacy root", async () => {
  const f = await setup();
  // the default state folder, as with no --state
  const { env, state } = defaultState(f.temp);
  let running: Started | undefined;
  try {
    running = await start(["--root", f.root, "--bind", "127.0.0.1", "--port", "19443", "--pair"], env, true);
    const ca = await readFile(join(state, "certificate.pem"), "utf8");
    const paired = await (
      await call(`${running.address}/v1/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...running.pairing, deviceName: "CLI test" }),
        ca,
      })
    ).json();
    const health = await call(`${running.address}/v1/health`, {
      headers: { Authorization: `Bearer ${paired.token}` },
      ca,
    });
    assert.equal((await health.json()).receiverId, running.pairing!.receiverId);
    const m = meta({ relativePath: "Été/صور/Job A" });
    const a = await (await upload(running.address, ca, paired.token, m)).json();
    const b = await (await upload(running.address, ca, paired.token, m)).json();
    assert.deepEqual(a, b); // a retry is the same receipt
    assert.deepEqual(await readFile(join(f.root, m.relativePath, m.filename)), jpeg);

    const busy = run(["--state", state, "--list-devices"], env);
    assert.equal(busy.status, 1);
    assert.match(busy.stderr, /in use/);
    const code = await stop(running.process);
    if (process.platform !== "win32") assert.equal(code, 0); // closed cleanly
    running = undefined;

    // no flags: the remembered root, bind and port
    running = await start([], env, false);
    assert.equal(running.address, "https://127.0.0.1:19443");
    const again = await call(`${running.address}/v1/photos/${m.photoId}`, {
      headers: { Authorization: `Bearer ${paired.token}` },
      ca,
    });
    assert.deepEqual(await again.json(), a);
    await stop(running.process);
    running = undefined;

    const revoked = run(["--revoke", paired.deviceId], env);
    assert.equal(revoked.status, 0, revoked.stderr);
    running = await start([], env, false);
    const refused = await call(`${running.address}/v1/health`, {
      headers: { Authorization: `Bearer ${paired.token}` },
      ca,
    });
    assert.equal(refused.status, 401);
    await stop(running.process);
    running = undefined;

    // A receiver from before the root was remembered: guessing it could send photos somewhere new.
    const config = join(state, "receiver-config.json");
    await rm(config);
    const legacy = run([], env);
    assert.equal(legacy.status, 1);
    assert.match(legacy.stderr, /Start once with --root/);
    await assert.rejects(() => readFile(config));
  } finally {
    if (running) await stop(running.process);
    await f.cleanup();
  }
});

const lan = await detectLanAddress().catch(() => null);

test.skipIf(!lan)(
  "CLI: finds this computer's LAN by itself, skips a busy saved port, and keeps the new one",
  async () => {
    const f = await setup();
    const { env, state } = defaultState(f.temp);
    // a port already taken on that address, saved as the receiver's own
    const blocker: Server = createServer();
    await new Promise<void>((resolve) => blocker.listen(0, lan!.address, resolve));
    const occupied = (blocker.address() as { port: number }).port;
    const { mkdir } = await import("node:fs/promises");
    await mkdir(state, { recursive: true, mode: 0o700 });
    await writeFile(
      join(state, "receiver-config.json"),
      JSON.stringify({ version: 1, root: f.root, port: occupied, bind: "auto" }),
    );
    let running: Started | undefined;
    try {
      running = await start([], env, true);
      assert.equal(running.pairing!.endpoint, running.address);
      assert.ok(running.address.includes(lan!.address.includes(":") ? `[${lan!.address}]` : lan!.address));
      const port = Number(running.address.split(":").at(-1));
      assert.notEqual(port, occupied);
      const saved = JSON.parse(await readFile(join(state, "receiver-config.json"), "utf8"));
      assert.equal(saved.bind, "auto");
      assert.equal(saved.port, port);
      await stop(running.process);
      running = undefined;
      blocker.close();
      running = await start([], env, false);
      assert.equal(Number(running.address.split(":").at(-1)), port); // kept, not back to the old one
    } finally {
      blocker.close();
      if (running) await stop(running.process);
      await f.cleanup();
    }
  },
);
