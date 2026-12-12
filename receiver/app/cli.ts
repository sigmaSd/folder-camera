// The receiver on the command line, with no window: `pnpm cli` (node app/cli.ts) from this folder. The same
// engine, state folder and settings as the desktop app (src/receiver.ts), so a state folder moves between them
// with its phones still paired; only one of them may hold it at a time.
//   pnpm cli                      start: the remembered folder, network and port (first use: a pairing QR)
//   pnpm cli --pair               start and show a new pairing QR
//   pnpm cli --list-devices       the paired phones (the receiver must be stopped)
//   pnpm cli --revoke DEVICE-ID   a phone can't send any more (the receiver must be stopped)

import QRCode from "qrcode";
import { pairingNeeded } from "../src/receiver-settings.ts";
import { Receiver } from "../src/receiver.ts";
import { stateDirectory } from "../src/state-directory.ts";

const HELP = `Folder Camera receiver
Start: pnpm cli — automatically selects your LAN and displays a QR on first use.
[--root DIR] [--bind auto|PRIVATE-IP] [--host ip|HOST-NAME] [--state DIR] [--port 8443] [--pair]
Root defaults to ~/Captures; destination, port, bind and host preferences are remembered.
--host gives phones a local host name (pc.home.lan) instead of the IP; --host ip goes back to the IP.
State defaults to $XDG_STATE_HOME/folder-camera or ~/.local/state/folder-camera.
[--max-mib 64] [--concurrency 2] [--timeout-seconds 240]
Offline management (stop receiver first): [--state DIR] --list-devices | --revoke DEVICE-ID`;

const VALUES = [
  "--root",
  "--state",
  "--bind",
  "--host",
  "--port",
  "--max-mib",
  "--concurrency",
  "--timeout-seconds",
  "--revoke",
];

function options(args: string[]) {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (["--pair", "--list-devices", "--help"].includes(arg)) flags.add(arg);
    else if (VALUES.includes(arg) && args[i + 1] && !args[i + 1].startsWith("--")) values.set(arg, args[++i]);
    else throw new Error("Unknown option or missing option value");
  }
  return { values, flags };
}

async function showPairing(receiver: Receiver) {
  const { pairing } = receiver.snapshot();
  if (!pairing) return;
  console.log("Temporary pairing payload (expires in five minutes):");
  console.log(JSON.stringify(pairing));
  console.log(await QRCode.toString(JSON.stringify(pairing), { type: "terminal", small: true }));
}

export async function main(args: string[]) {
  const { values, flags } = options(args);
  if (flags.has("--help")) return console.log(HELP);
  const state = stateDirectory(values.get("--state"), {
    xdgStateHome: process.env.XDG_STATE_HOME,
    home: process.env.HOME,
    platform: process.platform,
    localAppData: process.env.LOCALAPPDATA,
  });
  const receiver = new Receiver(state, values);
  const management = flags.has("--list-devices") || values.has("--revoke");
  await receiver.init(management);
  if (management) {
    try {
      if (flags.has("--list-devices")) console.log(JSON.stringify(receiver.auth.list(), null, 2));
      else {
        await receiver.auth.revoke(values.get("--revoke")!);
        console.log("Device revoked");
      }
    } finally {
      await receiver.close();
    }
    return;
  }

  let stopping = false;
  const stopped = Promise.withResolvers<void>();
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    stopped.resolve();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  try {
    await receiver.start();
    const s = receiver.snapshot();
    const automatic = s.interfaceName ? ` (${s.interfaceName}, automatic)` : "";
    console.log(
      `Folder Camera v1\nAddress: ${s.endpoint}${automatic}\nDestination: ${s.root}\nState: ${state}\n` +
        `Receiver ID: ${s.receiverId}\nCertificate SHA-256: ${s.fingerprint}\n` +
        "Pairing: first use displays a QR automatically; --pair creates a new single-use QR.",
    );
    if (pairingNeeded(receiver.auth.list(), flags.has("--pair"))) {
      if (!receiver.snapshot().pairing) await receiver.pair();
      await showPairing(receiver);
    }
    // An automatic bind follows the PC to a new network (a phone hotspot that hands out a new subnet…).
    let address = s.endpoint;
    const follow = setInterval(() => {
      void receiver.refreshNetwork().then(async () => {
        const now = receiver.snapshot();
        if (now.endpoint === address || stopping) return;
        address = now.endpoint;
        if (!address) return console.log("LAN address lost; waiting for Wi-Fi or Ethernet.");
        console.log(
          `Address changed: ${address}${now.interfaceName ? ` (${now.interfaceName}, automatic)` : ""}. ` +
            "Paired phones keep the same certificate; update the address on the phone or scan a new pairing QR.",
        );
        if (now.pairing) await showPairing(receiver);
      });
    }, 10_000);
    await stopped.promise;
    clearInterval(follow);
  } finally {
    await receiver.close();
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : "Receiver failed");
    process.exit(1);
  });
}
