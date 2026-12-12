// The desktop app without Electron: the window's server and its guard, the desktop core, launch at login's
// entries, and the update notice.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { startupEntry } from "../app/autostart.ts";
import { Desktop } from "../app/desktop.ts";
import { cookieName } from "../app/guard.ts";
import { serveWindow } from "../app/server.ts";
import { newer, pickUpdate } from "../app/updates.ts";
import { assert, setup } from "./helpers.ts";

const release = (tag: string, more: object = {}) => ({
  tag_name: tag,
  html_url: `https://github.com/sigmaSd/folder-camera/releases/tag/${tag}`,
  draft: false,
  prerelease: false,
  ...more,
});

test("update notice: only receiver releases count, the newest published one above this version", () => {
  assert.equal(newer("2.0.1", "2.0.0"), true);
  assert.equal(newer("2.0.0", "2.0.0"), false);
  assert.equal(newer("1.9.9", "2.0.0"), false);
  assert.equal(newer("2.10.0", "2.9.0"), true); // numbers, not text
  assert.equal(newer("2.1.0-beta.1", "2.0.0"), false);
  const releases = [
    release("v1.0.9"), // the Android app
    release("receiver-engine-v9.0.0"), // the engine package
    release("receiver-v2.3.0", { draft: true }),
    release("receiver-v2.2.0", { prerelease: true }),
    release("receiver-v2.1.0"),
    release("receiver-v2.0.1"),
    release("receiver-v1.2.0"),
  ];
  assert.deepEqual(pickUpdate(releases, "2.0.0"), {
    version: "2.1.0",
    url: "https://github.com/sigmaSd/folder-camera/releases/tag/receiver-v2.1.0",
  });
  assert.equal(pickUpdate(releases, "2.1.0"), null);
  assert.equal(pickUpdate({ message: "API rate limit exceeded" }, "2.0.0"), null);
  // a link somewhere else is not followed: the website instead
  assert.equal(
    pickUpdate([release("receiver-v3.0.0", { html_url: "https://evil.example/" })], "2.0.0")?.url,
    "https://sigmasd.github.io/folder-camera/",
  );
});

test("launch at login: the program's path is quoted for the .desktop file and the plist", () => {
  const linux = startupEntry('/home/a b/$x`y"%.AppImage', "linux");
  assert.match(linux, /^Exec="\/home\/a b\/\\\$x\\`y\\"%%\.AppImage" --background$/m);
  const mac = startupEntry("/Applications/A & B.app/Contents/MacOS/x", "darwin");
  assert.match(
    mac,
    /<string>\/Applications\/A &amp; B\.app\/Contents\/MacOS\/x<\/string><string>--background<\/string>/,
  );
});

test("the window's server: only the window gets in; its buttons drive the receiver; a new version is said once", async () => {
  const f = await setup();
  let releases = [release("v9.9.9")]; // GitHub, as the test makes it
  const desktop = new Desktop({
    state: f.state,
    values: new Map([
      ["--root", f.root],
      ["--bind", "127.0.0.1"],
      ["--port", "19531"],
    ]),
    version: "2.0.0",
    launcher: null,
    updatable: true,
    fetch: (() => Promise.resolve(Response.json(releases))) as typeof fetch,
  });
  const told: string[] = [];
  desktop.shell = {
    chooseFolder: () => Promise.resolve(join(f.temp, "chosen")),
    openFolder: () => Promise.resolve(),
    showWindow: () => {},
    notifyUpdate: (u) => told.push(u.version),
    quit: () => {},
    tray: true,
  };
  assert.equal(await desktop.boot(), "ready"); // asked GitHub once: nothing newer
  const served = await serveWindow(desktop, join(f.temp, "no-pages"), null);
  const cookie = `${cookieName(served.port)}=${served.secret}`;
  const api = (path: string, body?: unknown, headers: Record<string, string> = { cookie }) =>
    fetch(`${served.origin}/api/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...headers, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  try {
    assert.ok(served.port >= 20000 && served.port < 32000);
    assert.equal((await api("state", undefined, {})).status, 403); // no cookie: another program
    assert.equal((await api("stop", {}, { cookie, origin: "https://evil.example" })).status, 403);
    const state = await (await api("state")).json();
    assert.equal(state.status, "ready");
    assert.equal(state.appVersion, "2.0.0");
    assert.equal(state.tray, true);

    const named = await (await api("network", { bind: "127.0.0.1", host: " pc.home.lan " })).json();
    assert.equal(named.endpoint, "https://pc.home.lan:19531");
    const back = await (await api("network", { bind: "127.0.0.1", host: "" })).json();
    assert.equal(back.endpoint, "https://127.0.0.1:19531"); // empty: the address again
    const refused = await api("network", { bind: "8.8.8.8", host: "" });
    assert.equal(refused.status, 400);
    assert.match((await refused.json()).error, /private addresses/);

    const chosen = await (await api("choose-folder", {})).json();
    assert.equal(chosen.root, join(f.temp, "chosen"));
    assert.equal((await (await api("close-to-tray", { enabled: true })).json()).closeToTray, true);
    assert.equal(desktop.closeToTray, true);
    assert.equal((await api("autostart", { enabled: true })).status, 400); // from the checkout: nothing to start

    // a new version: shown in the window, said once
    assert.equal((await (await api("state")).json()).update, null);
    releases = [release("receiver-v2.1.0"), release("v9.9.9")];
    await desktop.checkUpdate();
    await desktop.checkUpdate();
    assert.deepEqual(told, ["2.1.0"]);
    assert.equal((await (await api("state")).json()).update.version, "2.1.0");
    await api("update-checks", { enabled: false });
    assert.equal((await (await api("state")).json()).update, null);
    await desktop.checkUpdate();
    assert.deepEqual(told, ["2.1.0"]); // turned off: not asked
    const saved = JSON.parse(await readFile(join(f.state, "desktop-settings.json"), "utf8"));
    assert.deepEqual(saved, { version: 1, closeToTray: true, updateChecks: false });

    // the control API answers for the same receiver, and goes away with it
    const instance = JSON.parse(await readFile(join(f.state, "desktop-instance.json"), "utf8"));
    const status = await fetch(`http://127.0.0.1:${instance.port}/status`, {
      headers: { Authorization: `Bearer ${instance.token}` },
    });
    assert.equal((await status.json()).address, "https://127.0.0.1:19531");
  } finally {
    await served.close();
    await desktop.close();
    await assert.rejects(() => readFile(join(f.state, "desktop-instance.json")));
    await f.cleanup();
  }
});
