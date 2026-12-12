import { test } from "vite-plus/test";
import { strict as assert } from "node:assert";
import { join, resolve } from "node:path";
import { defaultRoutes, selectLanAddress } from "../src/lan.ts";
import { pairingNeeded, receiverSettings } from "../src/receiver-settings.ts";

const addrInUse = () => Object.assign(new Error("address in use"), { code: "EADDRINUSE" });

test("automatic LAN selects physical Wi-Fi, skipping Docker, VPNs, loopback and public addresses", () => {
  const selected = selectLanAddress([
    { name: "lo", address: "127.0.0.1", internal: true },
    { name: "tailscale0", address: "fd7a:115c:a1e0::1" },
    { name: "docker0", address: "172.17.0.1" },
    { name: "br-123abc", address: "172.18.0.1" },
    { name: "tun0", address: "10.0.0.1" },
    { name: "nordlynx", address: "10.5.0.1" },
    { name: "custom-vpn", address: "10.6.0.1", mac: "00:00:00:00:00:00" },
    { name: "eth9", address: "203.0.113.10" },
    { name: "wlan0", address: "192.168.1.38" },
  ]);
  assert.deepEqual(selected, {
    address: "192.168.1.38",
    interfaceName: "wlan0",
  });
});
test("LAN routing metric selects Ethernet or Wi-Fi; no internet route is required", () => {
  const devices = [
    { name: "wlan0", address: "192.168.1.20" },
    {
      name: "enp2s0",
      address: "10.1.0.20",
    },
  ];
  assert.equal(
    selectLanAddress(devices, [
      { name: "enp2s0", metric: 100 },
      {
        name: "wlan0",
        metric: 600,
      },
    ]).interfaceName,
    "enp2s0",
  );
  assert.equal(
    selectLanAddress(devices, [
      { name: "wlan0", metric: 50 },
      {
        name: "enp2s0",
        metric: 100,
      },
    ]).interfaceName,
    "wlan0",
  );
  assert.equal(selectLanAddress(devices).interfaceName, "wlan0");
  assert.deepEqual(selectLanAddress([{ name: "en0", address: "fd12:3456::20" }]), {
    address: "fd12:3456::20",
    interfaceName: "en0",
  });
  assert.throws(() => selectLanAddress([{ name: "lo", address: "127.0.0.1" }]), /No usable private LAN/);
});
test("Linux default-route parsing rejects down and non-default routes", () => {
  const routes = defaultRoutes(
    "Iface Destination Gateway Flags RefCnt Use Metric Mask MTU Window IRTT\nwlan0 00000000 0101A8C0 0003 0 0 600 00000000 0 0 0\nenp0 00000000 0100000A 0003 0 0 100 00000000 0 0 0\neth1 00000000 0100000A 0000 0 0 1 00000000 0 0 0\nwlan0 0001A8C0 00000000 0001 0 0 600 00FFFFFF 0 0 0",
  );
  assert.deepEqual(routes, [
    { name: "enp0", metric: 100 },
    {
      name: "wlan0",
      metric: 600,
    },
  ]);
});
test("zero-option startup defaults are persistent, overrides are remembered and bind auto restores discovery", () => {
  const defaults = receiverSettings(new Map(), null, resolve("home-test"));
  assert.deepEqual(defaults, {
    version: 1,
    root: join(resolve("home-test"), "Captures"),
    port: 8443,
    bind: "auto",
    host: "ip",
  });
  const saved = receiverSettings(
    new Map([
      ["--root", resolve("captures")],
      ["--port", "9443"],
      ["--bind", "127.0.0.1"],
    ]),
    defaults,
    resolve("home-test"),
  );
  assert.deepEqual(receiverSettings(new Map(), saved, resolve("different-home")), saved);
  assert.equal(receiverSettings(new Map([["--bind", "auto"]]), saved).bind, "auto");
  assert.throws(() => receiverSettings(new Map([["--port", "NaN"]]), null, resolve("home-test")));
  assert.throws(() => receiverSettings(new Map(), { root: "relative" }));
  // 1.x receivers wrote no host: the IP, as before
  assert.equal(
    receiverSettings(new Map(), { version: 1, root: resolve("x"), port: 8443, bind: "auto" }).host,
    "ip",
  );
  assert.equal(receiverSettings(new Map([["--host", "pc.home.lan"]]), saved).host, "pc.home.lan");
  assert.throws(() => receiverSettings(new Map([["--host", "192.168.1.5"]]), saved), /--host/);
  assert.throws(() => receiverSettings(new Map(), { ...saved, host: "bad name" }), /host name/);
  assert.equal(pairingNeeded([], false), true);
  assert.equal(pairingNeeded([{ revoked: true }], false), true);
  assert.equal(pairingNeeded([{ revoked: false }], false), false);
  assert.equal(pairingNeeded([{ revoked: false }], true), true);
});

test("automatic occupied port advances; explicit ports and other failures never get hidden", async () => {
  const { listenWithFallback } = await import("../src/listen.ts");
  const attempts: number[] = [];
  const chosen = listenWithFallback(8443, false, (port) => {
    attempts.push(port);
    if (port < 8445) throw addrInUse();
    return "listener";
  });
  assert.deepEqual(attempts, [8443, 8444, 8445]);
  assert.deepEqual(chosen, { server: "listener", port: 8445 });
  assert.throws(
    () =>
      listenWithFallback(8443, true, () => {
        throw addrInUse();
      }),
    /address in use/,
  );
  assert.throws(
    () =>
      listenWithFallback(8443, false, () => {
        throw Object.assign(new Error("permission denied"), { code: "EACCES" });
      }),
    /permission denied/,
  );
});

test("host names: what the phone may be given instead of an IP", async () => {
  const { endpoint, hostName } = await import("../src/validation.ts");
  for (const name of ["pc.home.lan", "pc.local", "PC-1.Home.Lan", "desk", "a1.b2.example"]) {
    assert.equal(hostName(name), true, name);
  }
  for (const name of [
    "",
    "192.168.1.5",
    "fd00::1",
    "-pc.lan",
    "pc-.lan",
    "pc..lan",
    "pc lan",
    "pc_1.lan",
    "1.2.3",
    "x".repeat(64),
  ]) {
    assert.equal(hostName(name), false, name);
  }
  assert.equal(endpoint("https://pc.home.lan:8443"), "https://pc.home.lan:8443");
  assert.equal(endpoint("https://192.168.1.5:8443"), "https://192.168.1.5:8443");
  assert.throws(() => endpoint("https://8.8.8.8:8443"), /invalid_endpoint/);
  assert.throws(() => endpoint("http://pc.home.lan:8443"), /invalid_endpoint/);
});

test("address choices: every private address, virtual ones marked and listed after, never loopback or public", async () => {
  const { lanChoices } = await import("../src/lan.ts");
  const choices = lanChoices([
    { name: "lo", address: "127.0.0.1", internal: true },
    { name: "docker0", address: "172.17.0.1" },
    { name: "enp3s0", address: "192.168.1.20" },
    { name: "wlp2s0", address: "10.0.0.7" },
    { name: "enp3s0", address: "fd12::20" },
    { name: "enp3s0", address: "fe80::1" },
    { name: "ppp0", address: "203.0.113.9" },
  ]);
  assert.deepEqual(choices, [
    { address: "192.168.1.20", interfaceName: "enp3s0", virtual: false },
    { address: "10.0.0.7", interfaceName: "wlp2s0", virtual: false },
    { address: "172.17.0.1", interfaceName: "docker0", virtual: true },
    { address: "fd12::20", interfaceName: "enp3s0", virtual: false },
  ]);
});
