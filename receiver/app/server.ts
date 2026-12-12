// The window's server, on 127.0.0.1: its page (app/ui, built into app/ui/dist) and the small API the page
// calls, behind the guard (app/guard.ts: only this launch's window gets in). The phones never come here: they
// talk to the receiver's own HTTPS listener on the LAN (src/server.ts).

import { createServer } from "node:net";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import type { Desktop } from "./desktop.ts";
import { CSP, guard, newSecret } from "./guard.ts";
import { type Handler, serve } from "./http.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

/** What the page's buttons do; each answers with the new state, or { error } (shown in the window). */
type Action = (desktop: Desktop, body: Record<string, unknown>) => Promise<unknown>;

const flag = (value: unknown) => {
  if (typeof value !== "boolean") throw new Error("Invalid setting");
  return value;
};

const ACTIONS: Record<string, Action> = {
  start: (d) => d.start(),
  stop: (d) => d.stop(),
  pair: (d) => d.pair(),
  revoke: (d, { id }) => {
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) throw new Error("Invalid phone");
    return d.revoke(id);
  },
  "choose-folder": (d) => d.chooseFolder(),
  "open-folder": (d) => d.openFolder(),
  autostart: (d, { enabled }) => d.setAutostart(flag(enabled)),
  "close-to-tray": (d, { enabled }) => d.setCloseToTray(flag(enabled)),
  "update-checks": (d, { enabled }) => d.setUpdateChecks(flag(enabled)),
  quit: (d) => Promise.resolve(d.shell.quit()),
  network: (d, { bind, host }) => {
    if (typeof bind !== "string" || typeof host !== "string" || host.length > 253) {
      throw new Error("Invalid network setting");
    }
    return d.setNetwork(bind, host.trim() || "ip");
  },
};

/** The app's files: the built page and the licenses (from the checkout, or the package). */
async function file(dir: string, path: string): Promise<Response | null> {
  const name = path === "/" ? "index.html" : path.slice(1);
  if (!/^[\w.-]+(\/[\w.-]+)*$/.test(name) || name.split("/").includes("..")) return null;
  const type = TYPES[extname(name)];
  if (!type) return null;
  try {
    return new Response(await readFile(join(dir, name)), {
      headers: {
        "content-type": type,
        "content-security-policy": CSP,
        "x-content-type-options": "nosniff",
        "cache-control": "no-store",
      },
    });
  } catch {
    return null;
  }
}

export function answer(desktop: Desktop, pages: string, port: () => number, secret: string): Handler {
  return async (req) => {
    const refused = guard(req, { secret, port });
    if (refused) return refused;
    const { pathname } = new URL(req.url);
    if (req.method === "GET" && pathname === "/api/state") return Response.json(desktop.snapshot());
    if (req.method === "GET" && pathname === "/api/networks") return Response.json(desktop.networks());
    const action =
      req.method === "POST" && pathname.startsWith("/api/") ? ACTIONS[pathname.slice(5)] : undefined;
    if (action) {
      try {
        const body = req.headers.get("content-type")?.startsWith("application/json") ? await req.json() : {};
        await action(desktop, body && typeof body === "object" ? body : {});
        return Response.json(desktop.snapshot());
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
      }
    }
    if (req.method === "GET")
      return (await file(pages, pathname)) ?? new Response("Not found", { status: 404 });
    return new Response("Not found", { status: 404 });
  };
}

/** Is `port` free on 127.0.0.1? */
const free = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });

/**
 * A port for the window, kept from one launch to the next while it's free (a page's storage belongs to its
 * origin, port included), chosen in 20000–31999: under every system's range of temporary ports.
 */
async function windowPort(saved: number | null) {
  if (saved && (await free(saved))) return saved;
  for (;;) {
    const port = 20000 + Math.floor(Math.random() * 12000);
    if (await free(port)) return port;
  }
}

/** Serve the window's page and API; `savedPort` the port of last time, if any. */
export async function serveWindow(desktop: Desktop, pages: string, savedPort: number | null) {
  const secret = newSecret();
  let port = 0;
  const served = await serve(
    answer(desktop, pages, () => port, secret),
    { hostname: "127.0.0.1", port: await windowPort(savedPort) },
  );
  port = served.port;
  return { origin: `http://127.0.0.1:${port}`, port, secret, close: () => served.close() };
}
