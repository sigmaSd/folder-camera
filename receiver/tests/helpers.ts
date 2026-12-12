// Shared by the tests: a scratch receiver (state, photo root, auth, store) and the phone's side of HTTPS.
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { request } from "node:https";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { Auth } from "../src/auth.ts";
import { PhotoStore } from "../src/store.ts";
import type { Metadata } from "../src/validation.ts";
import { strict as assert } from "node:assert";
export { assert };
// A generated development-only 16×16 JPEG; real camera behavior still needs a device.
export const jpeg = readFileSync(new URL("./fixtures/photo.jpg", import.meta.url));
export function meta(overrides: Partial<Metadata> = {}): Metadata {
  return {
    version: 1,
    photoId: crypto.randomUUID(),
    relativePath: "Été/صور/Job A",
    filename: "20261004_test.jpg",
    mimeType: "image/jpeg",
    byteSize: jpeg.length,
    sha256: createHash("sha256").update(jpeg).digest("hex"),
    ...overrides,
  };
}
export const stream = (data: Uint8Array = jpeg) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data);
      controller.close();
    },
  });
export async function setup() {
  const dir = fileURLToPath(new URL("../../.work/tests/", import.meta.url));
  await mkdir(dir, { recursive: true });
  // the real path: the system's temp folder can sit behind a symlink (macOS' /var), which a root may not
  const temp = await realpath(await mkdtemp(join(dir, "receiver-")));
  const root = join(temp, "photos");
  const state = join(temp, "state");
  await mkdir(state, { mode: 0o700 });
  const auth = new Auth(state);
  await auth.init();
  const store = new PhotoStore(root, state, auth.receiverId);
  await store.init();
  return {
    temp,
    root,
    state,
    auth,
    store,
    async cleanup() {
      await rm(temp, { recursive: true, force: true });
    },
  };
}
export async function rejected(fn: () => Promise<unknown>, code: string) {
  await assert.rejects(fn, (e: unknown) => e instanceof Error && e.message === code);
}

/** A response as the phone sees it. */
export interface PhoneResponse {
  status: number;
  json(): Promise<any>;
}
/** A request as the phone makes it: HTTPS trusting only the receiver's own certificate (`ca`). */
export function call(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: Uint8Array | string; ca?: string } = {},
): Promise<PhoneResponse> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      { method: init.method ?? "GET", headers: init.headers, ca: init.ca, agent: false },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString();
          resolve({ status: res.statusCode!, json: () => Promise.resolve(JSON.parse(text)) });
        });
      },
    );
    req.on("error", reject);
    req.end(init.body);
  });
}
