// The receiver's window: shows the state (asked every 1.5 s) and sends the buttons to the window's server
// (app/server.ts). Everything privileged happens there; this page only asks.

import "./desktop.ts";

interface Device {
  id: string;
  name: string;
  createdAt: number;
}
interface Arrival {
  filename: string;
  relativePath: string;
  receivedAt: number;
}
interface LanChoice {
  address: string;
  interfaceName: string;
  virtual: boolean;
}
interface State {
  status: string;
  error: string | null;
  initialized: boolean;
  root: string | null;
  bind: string | null;
  host: string | null;
  endpoint: string | null;
  interfaceName: string | null;
  active: number;
  pairing: { expiresAt: number } | null;
  qr: string | null;
  devices: Device[];
  recent: Arrival[];
  autostart: boolean;
  canAutostart: boolean;
  closeToTray: boolean;
  tray: boolean;
  appVersion: string;
  update: { version: string; url: string } | null;
  updateChecks: boolean | null;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let model: State | undefined;
let busy = false;

function message(text: string | null) {
  $("message").textContent = text ?? "";
  $("message").hidden = !text;
}

async function call(path: string, body?: unknown): Promise<State> {
  const response = await fetch(`/api/${path}`, {
    method: body === undefined && path === "state" ? "GET" : "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = (await response.json()) as State | { error: string };
  if ("error" in result && !("status" in result)) throw new Error(result.error);
  return result as State;
}

/** One button's work at a time; its error shows above the cards. */
async function action(path: string, body?: unknown) {
  if (busy) return;
  busy = true;
  document.body.classList.add("busy");
  try {
    message(null);
    render(await call(path, body ?? {}));
  } catch (error) {
    message(error instanceof Error ? error.message : String(error));
  } finally {
    busy = false;
    document.body.classList.remove("busy");
  }
}

function el(tag: string, value: string, className?: string) {
  const e = document.createElement(tag);
  e.textContent = value;
  if (className) e.className = className;
  return e;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function render(state: State) {
  model = state;
  const ready = state.status === "ready";
  $("status-dot").className = `dot ${ready ? "ready" : state.status === "error" ? "error" : ""}`;
  $("status-title").textContent = ready
    ? "Ready to receive"
    : state.status === "starting"
      ? "Starting receiver…"
      : state.status === "pausing"
        ? "Finishing transfers…"
        : state.status === "error"
          ? "Connection needs attention"
          : "Receiver paused";
  $("status-subtitle").textContent = state.active
    ? `${plural(state.active, "photo is", "photos are")} arriving`
    : ready
      ? "Photos stay organized, automatically"
      : (state.error ?? "Your photos and pairing are kept safe");
  $("power").textContent = ready ? "Pause" : "Start";
  $<HTMLButtonElement>("power").disabled =
    !state.initialized || ["starting", "pausing"].includes(state.status);
  $("root").textContent = state.root ?? "Choose your existing capture folder to continue.";
  $("folder-name").textContent = state.root
    ? (state.root
        .replace(/[\\/]+$/, "")
        .split(/[\\/]/)
        .pop() ?? state.root)
    : "Choose a folder";
  $("active").textContent = state.active
    ? `${plural(state.active, "transfer", "transfers")} in progress`
    : "No transfers in progress";
  $("connection").textContent = state.endpoint
    ? `${state.endpoint} · Encrypted transfer`
    : "Local storage · Encrypted transfer";

  $("qr").hidden = !state.qr;
  $("qr-empty").hidden = !!state.qr;
  if (state.qr) $<HTMLImageElement>("qr").src = `data:image/svg+xml;base64,${btoa(state.qr)}`;
  $("qr-hint").textContent = !ready
    ? "Start receiving to pair a phone."
    : state.devices.length
      ? "Your phone is paired. Add another when needed."
      : "Create a code to connect your phone.";
  $<HTMLButtonElement>("pair").disabled = !ready;
  $("pair").textContent = state.pairing
    ? "Refresh pairing code"
    : state.devices.length
      ? "Pair another phone"
      : "Create pairing code";
  $("expiry").textContent = state.pairing
    ? `Single-use code · expires in ${Math.max(0, Math.ceil((state.pairing.expiresAt - Date.now()) / 60000))} min`
    : "Your phone and computer must use the same local network.";

  $("phone-count").textContent = plural(state.devices.length, "phone", "phones");
  $("devices").replaceChildren();
  if (!state.devices.length) $("devices").append(el("p", "Your paired phones will appear here.", "muted"));
  for (const device of state.devices) {
    const row = el("div", "", "device"),
      info = el("div", "", "device-text");
    info.append(
      el("strong", device.name || "Phone"),
      el("small", `Paired securely · ${new Date(device.createdAt).toLocaleDateString()}`),
    );
    const revoke = el("button", "Disconnect", "quiet");
    revoke.onclick = () => {
      if (confirm(`Disconnect ${device.name || "this phone"}? Saved photos stay where they are.`)) {
        action("revoke", { id: device.id });
      }
    };
    row.append(el("span", "▣", "arrival-icon"), info, revoke);
    $("devices").append(row);
  }
  if (state.recent.length) {
    $("arrivals").replaceChildren();
    for (const photo of state.recent) {
      const row = el("div", "", "arrival"),
        info = el("div", "", "arrival-text");
      info.append(el("strong", photo.filename), el("small", photo.relativePath));
      const time = new Date(photo.receivedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      row.append(el("span", "✓", "arrival-icon"), info, el("time", time));
      $("arrivals").append(row);
    }
  }
  $<HTMLButtonElement>("open").disabled = !state.root;

  $("app-version").textContent = state.appVersion;
  $("update").hidden = !state.update;
  if (state.update) {
    $("update-text").textContent = `Folder Camera Receiver ${state.update.version} is out.`;
    $<HTMLAnchorElement>("notes").href = state.update.url;
  }
  $("about").textContent =
    `Folder Camera Receiver ${state.appVersion}` +
    (state.update ? ` · ${state.update.version} is out` : "") +
    ". Originals remain on your phone.";

  // settings: not while the user is changing them
  if (!$<HTMLDialogElement>("settings-dialog").open) {
    $<HTMLInputElement>("autostart").checked = state.autostart;
    $<HTMLInputElement>("close-to-tray").checked = state.closeToTray;
    $<HTMLInputElement>("update-checks").checked = !!state.updateChecks;
  }
  $("autostart-setting").hidden = !state.canAutostart && !state.autostart;
  $("tray-setting").hidden = !state.tray;
  $("updates-setting").hidden = state.updateChecks === null;
  if (state.error && !busy) message(state.error);
}

/** The settings' network section, filled from this PC's addresses when Settings opens. */
async function fillNetwork() {
  const choices = (await (await fetch("/api/networks")).json()) as LanChoice[];
  const select = $<HTMLSelectElement>("bind");
  const current = model?.bind ?? "auto";
  const auto = el(
    "option",
    `Automatic${model?.bind === "auto" && model.interfaceName ? ` (now ${model.interfaceName})` : ""}`,
  ) as HTMLOptionElement;
  auto.value = "auto";
  select.replaceChildren(auto);
  const listed = new Set<string>();
  for (const c of choices) {
    const option = el(
      "option",
      `${c.address} — ${c.interfaceName}${c.virtual ? " (VPN or virtual)" : ""}`,
    ) as HTMLOptionElement;
    option.value = c.address;
    listed.add(c.address);
    select.append(option);
  }
  if (current !== "auto" && !listed.has(current)) {
    const gone = el("option", `${current} (not on this computer now)`) as HTMLOptionElement;
    gone.value = current;
    select.append(gone);
  }
  select.value = current;
  $<HTMLInputElement>("host").value = model?.host && model.host !== "ip" ? model.host : "";
}

$("choose").onclick = () => action("choose-folder");
$("open").onclick = () => action("open-folder");
$("pair").onclick = () => action("pair");
$("power").onclick = () => action(model?.status === "ready" ? "stop" : "start");
$("settings-button").onclick = () => {
  fillNetwork().catch((e: Error) => message(e.message));
  $<HTMLDialogElement>("settings-dialog").showModal();
};
$("autostart").onchange = () => action("autostart", { enabled: $<HTMLInputElement>("autostart").checked });
$("close-to-tray").onchange = () =>
  action("close-to-tray", { enabled: $<HTMLInputElement>("close-to-tray").checked });
$("update-checks").onchange = () =>
  action("update-checks", { enabled: $<HTMLInputElement>("update-checks").checked });
$("network-save").onclick = () =>
  action("network", { bind: $<HTMLSelectElement>("bind").value, host: $<HTMLInputElement>("host").value });
$("update-open").onclick = () => {
  if (model?.update) window.open(model.update.url); // the shell opens it in the system's browser
};
$("quit").onclick = () => action("quit");
$("licenses").onclick = async () => {
  $("licenses-text").textContent = await (await fetch("/licenses.txt")).text();
  $<HTMLDialogElement>("licenses-dialog").showModal();
};

async function refresh() {
  try {
    render(await call("state"));
  } catch (e) {
    message(e instanceof Error ? e.message : "Receiver connection unavailable");
  }
}
refresh();
setInterval(refresh, 1500);
