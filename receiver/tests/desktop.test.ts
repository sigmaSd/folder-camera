import { test } from "vite-plus/test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Receiver } from "../src/receiver.ts";
import { PhotoStore } from "../src/store.ts";
import { certificate } from "../src/tls.ts";
import { independentRoots } from "../src/platform.ts";
import { stateDirectory } from "../src/state-directory.ts";
import { assert, call, jpeg, meta, setup, stream } from "./helpers.ts";

test("desktop folder changes preserve legacy receipts, old files and paired identity", async () => {
  const f = await setup();
  const first = meta();
  const receipt = await f.store.put(first, stream());
  // A pre-GUI receipt did not record its base directory.
  await writeFile(join(f.state, "receipts", first.photoId + ".json"), JSON.stringify(receipt));
  const r = new Receiver(
    f.state,
    new Map([
      ["--root", f.root],
      ["--bind", "127.0.0.1"],
      ["--port", "19521"],
    ]),
  );
  try {
    await r.init();
    await r.start();
    const identity = r.auth.receiverId;
    const pairing = r.snapshot().pairing!;
    const paired = await r.auth.pair({
      ...pairing,
      deviceName: "Desktop fixture phone",
    });
    const tls = await certificate(f.state, "127.0.0.1");
    const target = join(f.temp, "another-destination");
    await r.setRoot(target);
    const response = await call(r.address + "/v1/photos/" + first.photoId, {
      ca: tls.cert,
      headers: { Authorization: "Bearer " + paired.token },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), receipt);
    assert.deepEqual(await readFile(join(f.root, first.relativePath, first.filename)), jpeg);
    assert.equal(r.auth.receiverId, identity);
    assert.equal(r.snapshot().devices.length, 1);
    assert.equal((await certificate(f.state, "127.0.0.1")).fingerprint, tls.fingerprint);
    const newStore = new PhotoStore(target, f.state, identity);
    await newStore.init();
    const second = meta({ filename: "next.jpg" });
    await newStore.put(second, stream());
    assert.deepEqual(await readFile(join(target, second.relativePath, second.filename)), jpeg);
    await r.stop();
    await r.start();
    assert.equal(r.snapshot().pairing, null);
    await r.revoke(paired.deviceId);
    assert.equal(r.snapshot().devices.length, 0);
  } finally {
    await r.close().catch(() => {});
    await f.cleanup();
  }
});
test("desktop state lock excludes a second process and releases after close", async () => {
  const f = await setup();
  const values = new Map([
    ["--root", f.root],
    ["--bind", "127.0.0.1"],
    ["--port", "19522"],
  ]);
  const one = new Receiver(f.state, values),
    two = new Receiver(f.state, values);
  try {
    await one.init();
    await assert.rejects(() => two.init(), /in use/);
    await two.close();
    await one.close();
    await two.init();
  } finally {
    await one.close().catch(() => {});
    await two.close().catch(() => {});
    await f.cleanup();
  }
});
test("platform roots cannot overlap even through dot-prefixed descendants", async () => {
  const f = await setup();
  try {
    assert.equal(independentRoots(f.root, join(f.root, "..state")), false);
    assert.equal(independentRoots(f.root, f.state), true);
  } finally {
    await f.cleanup();
  }
});
test("Windows and macOS use native state locations", () => {
  assert.equal(
    stateDirectory(undefined, {
      platform: "win32",
      home: "C:\\Users\\Test",
      localAppData: "C:\\Users\\Test\\AppData\\Local",
    }),
    "C:\\Users\\Test\\AppData\\Local\\FolderCamera",
  );
  assert.equal(
    stateDirectory(undefined, { platform: "darwin", home: "/Users/Test" }),
    "/Users/Test/Library/Application Support/FolderCamera",
  );
});

test("a chosen address and host name: phones are given the name, saved, and it survives a restart", async () => {
  const f = await setup();
  const r = new Receiver(
    f.state,
    new Map([
      ["--root", f.root],
      ["--bind", "127.0.0.1"],
      ["--port", "19526"],
    ]),
  );
  try {
    await r.init();
    await r.start();
    assert.equal(r.snapshot().endpoint, "https://127.0.0.1:19526");
    const named = await r.setNetwork("127.0.0.1", "pc.home.lan");
    assert.equal(named.status, "ready"); // restarted on it
    assert.equal(named.endpoint, "https://pc.home.lan:19526");
    assert.equal(named.host, "pc.home.lan");
    // the pairing code carries the name: what the phone will connect to
    assert.equal((await r.pair()).pairing!.endpoint, "https://pc.home.lan:19526");
    await assert.rejects(() => r.setNetwork("8.8.8.8", "ip"), /private addresses/);
    await assert.rejects(() => r.setNetwork("127.0.0.1", "not a name"), /host name/);
    assert.equal(r.snapshot().host, "pc.home.lan"); // a refused change changes nothing
    await r.close();
    const again = new Receiver(f.state, new Map([["--port", "19526"]]));
    await again.init();
    assert.equal(again.settings.bind, "127.0.0.1");
    assert.equal(again.settings.host, "pc.home.lan");
    await again.close();
  } finally {
    await r.close().catch(() => {});
    await f.cleanup();
  }
});
